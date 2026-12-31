package scanner

import (
	"context"
	"fmt"
	"log"
	"math"
	"runtime"
	"sync"
	"time"

	"btc-explorer/backend/internal/blockchain"
	"btc-explorer/backend/internal/db"
	"btc-explorer/backend/internal/events"
	"btc-explorer/backend/internal/models"
	"github.com/btcsuite/btcd/btcjson"
	"github.com/btcsuite/btcd/chaincfg/chainhash"
	"gorm.io/gorm"
)

const (
	scanInterval        = 10 * time.Second
	repairInterval      = 60 * time.Second
	networkPollInterval = 30 * time.Second
	maxRetries          = 5
	initialBackoff      = 2 * time.Second
)

// btcToSatoshi converts a BTC-denomination float64 to satoshis (int64).
func btcToSatoshi(btc float64) int64 {
	return int64(math.Round(btc * 1e8))
}

type Scanner struct {
	rpc              *blockchain.MultiChainClient
	activeNet        sync.Map // map[string]context.CancelFunc
	legacyNet        sync.Map // map[string]bool
	registeredConfig sync.Map // map[string]string
}

func NewScanner(rpc *blockchain.MultiChainClient) *Scanner {
	return &Scanner{
		rpc: rpc,
	}
}

func (s *Scanner) Start() {
	go s.networkManager()
}

// networkManager polls the DB for enabled networks and starts/stops scanner goroutines.
func (s *Scanner) networkManager() {
	log.Printf("[NetworkManager] Starting dynamic network manager")
	for {
		var networks []models.Network
		db.DB.Find(&networks)

		foundSymbols := make(map[string]bool)
		for _, net := range networks {
			foundSymbols[net.Symbol] = true
			currentConfig := fmt.Sprintf("%s|%s|%s|%s|%s", net.Symbol, net.RpcHost, net.RpcPort, net.RpcUser, net.RpcPass)
			_, isActive := s.activeNet.Load(net.Symbol)
			prevConfig, _ := s.registeredConfig.Load(net.Symbol)

			if net.IsEnabled {
				if !isActive || prevConfig != currentConfig {
					if isActive {
						if cancel, ok := s.activeNet.Load(net.Symbol); ok {
							cancel.(context.CancelFunc)()
						}
						s.activeNet.Delete(net.Symbol)
						s.rpc.UnregisterNetwork(net.Symbol)
						s.registeredConfig.Delete(net.Symbol)
						log.Printf("[NetworkManager] RPC settings changed for %s, restarting scanner", net.Symbol)
					}

					ctx, cancel := context.WithCancel(context.Background())
					s.activeNet.Store(net.Symbol, cancel)

					err := s.rpc.RegisterNetwork(net)
					if err != nil {
						log.Printf("[NetworkManager] Failed to register %s: %v", net.Symbol, err)
						s.activeNet.Delete(net.Symbol)
						cancel()
						continue
					}
					s.registeredConfig.Store(net.Symbol, currentConfig)
					go s.scanLoop(ctx, net.Symbol)
					go s.repairLoop(ctx, net.Symbol)
					log.Printf("[NetworkManager] Started scanner for %s", net.Symbol)
				}
			} else if isActive {
				if cancel, ok := s.activeNet.Load(net.Symbol); ok {
					cancel.(context.CancelFunc)()
				}
				s.activeNet.Delete(net.Symbol)
				s.rpc.UnregisterNetwork(net.Symbol)
				s.registeredConfig.Delete(net.Symbol)
				log.Printf("[NetworkManager] Stopped scanner for %s (disabled)", net.Symbol)
			}
		}

		// Stop scanners for networks that were removed from the database
		s.activeNet.Range(func(key, value interface{}) bool {
			symbol := key.(string)
			if !foundSymbols[symbol] {
				cancel := value.(context.CancelFunc)
				cancel()
				s.activeNet.Delete(symbol)
				s.rpc.UnregisterNetwork(symbol)
				s.registeredConfig.Delete(symbol)
				log.Printf("[NetworkManager] Stopped scanner for %s (removed from DB)", symbol)
			}
			return true
		})
		time.Sleep(networkPollInterval)
	}
}

// scanLoop continuously syncs new blocks for a given network.
func (s *Scanner) scanLoop(ctx context.Context, network string) {
	log.Printf("[Scanner:%s] Starting scan loop", network)
	consecutiveErrors := 0
	for {
		select {
		case <-ctx.Done():
			log.Printf("[Scanner:%s] Scan loop stopped", network)
			return
		default:
			err := s.syncLatestBlocks(network)
			if err != nil {
				consecutiveErrors++
				backoff := time.Duration(math.Min(float64(initialBackoff)*math.Pow(2, float64(consecutiveErrors-1)), 300)) * time.Second
				log.Printf("[Scanner:%s] Sync error (attempt %d): %v — backing off %v", network, consecutiveErrors, err, backoff)
				time.Sleep(backoff)
			} else {
				consecutiveErrors = 0
				time.Sleep(scanInterval)
			}
		}
	}
}

// repairLoop re-indexes blocks that were not fully indexed.
func (s *Scanner) repairLoop(ctx context.Context, network string) {
	log.Printf("[Repairer:%s] Starting repair loop", network)
	for {
		select {
		case <-ctx.Done():
			return
		default:
			s.repairMissingBlocks(network)
			time.Sleep(repairInterval)
		}
	}
}

// syncLatestBlocks fetches and indexes new blocks, with reorg detection.
func (s *Scanner) syncLatestBlocks(network string) error {
	rpcHeight, err := s.rpc.GetLatestBlockCount(network)
	if err != nil {
		return fmt.Errorf("failed to get block count: %w", err)
	}

	var latestDBBlock models.Block
	db.DB.Where("network = ?", network).Order("number desc").First(&latestDBBlock)

	startHeight := latestDBBlock.Number + 1
	if latestDBBlock.ID == 0 {
		// First sync: start from genesis — but some chains start at block 1
		startHeight = 0
		if _, err := s.rpc.GetBlockHash(network, 0); err != nil {
			if _, err2 := s.rpc.GetBlockHash(network, 1); err2 == nil {
				startHeight = 1
				log.Printf("[Scanner:%s] Chain starts at block 1 (block 0 not found)", network)
			}
		}
	}

	// Reorg detection: verify our latest DB block still matches the chain
	if latestDBBlock.ID != 0 && latestDBBlock.Hash != "" {
		reorgDepth, err := s.detectReorg(network, latestDBBlock)
		if err != nil {
			log.Printf("[Scanner:%s] Reorg detection error: %v", network, err)
		} else if reorgDepth > 0 {
			log.Printf("[Scanner:%s] ⚠️  REORG detected at depth %d! Rolling back...", network, reorgDepth)
			forkHeight := latestDBBlock.Number - int64(reorgDepth)
			if err := s.handleReorg(network, forkHeight); err != nil {
				return fmt.Errorf("failed to roll back to block %d: %w", forkHeight, err)
			}
			// Resume right after the fork point so every replaced block is re-indexed
			startHeight = forkHeight + 1
		}
	}

	if startHeight > rpcHeight {
		return nil // Already synced
	}

	log.Printf("[Scanner:%s] Syncing blocks %d → %d", network, startHeight, rpcHeight)

	// --- Concurrency Setup (memory-bounded) ---
	type fetchedBlockData struct {
		hash           *chainhash.Hash
		blockVerboseTx *btcjson.GetBlockVerboseTxResult
		rawBlock       map[string]interface{}
		blockVerbose   *btcjson.GetBlockVerboseResult
		legacyTxs      []btcjson.TxRawResult
		isLegacy       bool
		err            error
	}

	const prefetchMax = 5000 // max blocks to prefetch ahead of consumer (~2.5GB at 8GB budget)
	prefetchBuffer := make(map[int64]fetchedBlockData, prefetchMax*2)
	prefetchSlots := make(chan struct{}, prefetchMax)
	var prefetchMutex sync.Mutex
	var nextToFetch int64 = startHeight
	legacyTxSem := make(chan struct{}, 100)

	workerCount := 30
	for i := 0; i < workerCount; i++ {
		go func() {
			for {
				prefetchSlots <- struct{}{} // wait for a free slot
				prefetchMutex.Lock()
				if nextToFetch > rpcHeight {
					prefetchMutex.Unlock()
					<-prefetchSlots
					return
				}
				h := nextToFetch
				nextToFetch++
				prefetchMutex.Unlock()

				var data fetchedBlockData
				data.hash, data.err = s.rpc.GetBlockHash(network, h)
				if data.err == nil {
					isLegacyVal, _ := s.legacyNet.Load(network)
					if isLegacyVal != true {
						data.blockVerboseTx, data.err = s.rpc.GetBlockVerboseTx(network, data.hash)
						if data.err == nil {
							data.rawBlock, _ = s.rpc.GetRawBlockVerboseTx(network, data.hash)
						} else {
							s.legacyNet.Store(network, true)
							data.isLegacy = true
							data.blockVerbose, data.err = s.rpc.GetBlockVerbose(network, data.hash)
						}
					} else {
						data.isLegacy = true
						data.blockVerbose, data.err = s.rpc.GetBlockVerbose(network, data.hash)
					}

					if data.isLegacy && data.err == nil {
						// Fetch all legacy TXs concurrently within this worker
						var wg sync.WaitGroup
						rawTxs := make([]btcjson.TxRawResult, len(data.blockVerbose.Tx))
						for i, txidStr := range data.blockVerbose.Tx {
							wg.Add(1)
							go func(index int, txid string) {
								defer wg.Done()
								legacyTxSem <- struct{}{}
								defer func() { <-legacyTxSem }()

								txhash, err := chainhash.NewHashFromStr(txid)
								if err != nil {
									return
								}
								rawTx, err := s.rpc.GetRawTransactionVerbose(network, txhash)
								if err == nil && rawTx != nil {
									rawTxs[index] = *rawTx
								}
								// Silently skip TXs not indexed (e.g. genesis coinbase)
							}(i, txidStr)
						}
						wg.Wait()

						// Filter out any nils
						var validTxs []btcjson.TxRawResult
						for _, t := range rawTxs {
							if t.Txid != "" {
								validTxs = append(validTxs, t)
							}
						}
						data.legacyTxs = validTxs
					}
				}

			prefetchMutex.Lock()
			prefetchBuffer[h] = data
			prefetchMutex.Unlock()
		}
	}()
}
// --- End Concurrency Setup ---

	for h := startHeight; h <= rpcHeight; h++ {
		var data fetchedBlockData
		for {
			prefetchMutex.Lock()
			if b, ok := prefetchBuffer[h]; ok {
				data = b
				delete(prefetchBuffer, h)
				prefetchMutex.Unlock()
				break
			}
			prefetchMutex.Unlock()
			time.Sleep(10 * time.Millisecond)
		}
		<-prefetchSlots // free one slot for the next block to be fetched

		if data.err != nil {
			return fmt.Errorf("failed to fetch block %d: %w", h, data.err)
		}

		if data.isLegacy {
			// Upsert block header for fallback
			block := models.Block{
				Number:     data.blockVerbose.Height,
				Hash:       data.blockVerbose.Hash,
				ParentHash: data.blockVerbose.PreviousHash,
				MerkleRoot: data.blockVerbose.MerkleRoot,
				Timestamp:  data.blockVerbose.Time,
				Size:       int32(data.blockVerbose.Size),
				Weight:     int32(data.blockVerbose.Weight),
				Version:    data.blockVerbose.Version,
				Bits:       data.blockVerbose.Bits,
				Nonce:      uint32(data.blockVerbose.Nonce),
				Difficulty: data.blockVerbose.Difficulty,
				TxCount:    len(data.legacyTxs),
				Network:    network,
				IsIndexed:  false,
			}
			db.DB.Where("network = ? AND hash = ?", network, block.Hash).Attrs(block).FirstOrCreate(&block)

			if len(data.legacyTxs) > 0 {
				dummyBlock := &btcjson.GetBlockVerboseTxResult{
					Hash:          data.blockVerbose.Hash,
					Height:        data.blockVerbose.Height,
					Time:          data.blockVerbose.Time,
					PreviousHash:  data.blockVerbose.PreviousHash,
					MerkleRoot:    data.blockVerbose.MerkleRoot,
					Version:       data.blockVerbose.Version,
					Size:          data.blockVerbose.Size,
					Weight:        data.blockVerbose.Weight,
					Bits:          data.blockVerbose.Bits,
					Nonce:         uint32(data.blockVerbose.Nonce),
					Difficulty:    data.blockVerbose.Difficulty,
					Tx:            data.legacyTxs,
				}
				s.ProcessBlockDetailsTx(network, dummyBlock, nil)
			}

			db.DB.Model(&models.Network{}).Where("symbol = ?", network).
				Updates(map[string]interface{}{
					"last_height": h,
					"last_hash":   data.blockVerbose.Hash,
				})

			if h%500 == 0 || h == rpcHeight {
				log.Printf("[Scanner:%s] Block #%d / %d (%.1f%%) (legacy mode)", network, h, rpcHeight, float64(h)/float64(rpcHeight)*100)
				runtime.GC()
			}
			continue
		}

		// Upsert block header
		block := models.Block{
			Number:     data.blockVerboseTx.Height,
			Hash:       data.blockVerboseTx.Hash,
			ParentHash: data.blockVerboseTx.PreviousHash,
			MerkleRoot: data.blockVerboseTx.MerkleRoot,
			Timestamp:  data.blockVerboseTx.Time,
			Size:       int32(data.blockVerboseTx.Size),
			Weight:     int32(data.blockVerboseTx.Weight),
			Version:    data.blockVerboseTx.Version,
			Bits:       data.blockVerboseTx.Bits,
			Nonce:      uint32(data.blockVerboseTx.Nonce),
			Difficulty: data.blockVerboseTx.Difficulty,
			TxCount:    len(data.blockVerboseTx.Tx),
			Network:    network,
			IsIndexed:  false,
		}

		result := db.DB.Where("network = ? AND hash = ?", network, block.Hash).
			Attrs(block).FirstOrCreate(&block)
		if result.Error != nil {
			log.Printf("[Scanner:%s] Error upserting block %d: %v", network, h, result.Error)
			continue
		}

		// Index all transactions using both structured and raw data
		s.ProcessBlockDetailsTx(network, data.blockVerboseTx, data.rawBlock)

		// Update network's last synced height
		db.DB.Model(&models.Network{}).Where("symbol = ?", network).
			Updates(map[string]interface{}{
				"last_height": h,
				"last_hash":   data.blockVerboseTx.Hash,
			})

		if h%500 == 0 || h == rpcHeight {
			log.Printf("[Scanner:%s] Block #%d / %d (%.1f%%)", network, h, rpcHeight, float64(h)/float64(rpcHeight)*100)
			runtime.GC()
		}
	}

	return nil
}

// detectReorg checks if the latest DB block's hash matches what the node has at that height.
// Returns the reorg depth (0 = no reorg).
func (s *Scanner) detectReorg(network string, latestBlock models.Block) (int, error) {
	rpcHash, err := s.rpc.GetBlockHash(network, latestBlock.Number)
	if err != nil {
		return 0, err
	}

	if rpcHash.String() == latestBlock.Hash {
		return 0, nil // No reorg
	}

	// Walk back to find divergence point
	depth := 1
	maxDepth := 100

	for depth < maxDepth {
		checkHeight := latestBlock.Number - int64(depth)
		if checkHeight < 0 {
			break
		}

		var dbBlock models.Block
		db.DB.Where("network = ? AND number = ?", network, checkHeight).First(&dbBlock)
		if dbBlock.ID == 0 {
			// Height was never indexed, so it can't confirm the fork point: keep walking back
			depth++
			continue
		}

		rpcHash, err := s.rpc.GetBlockHash(network, checkHeight)
		if err != nil {
			return depth, err
		}

		if rpcHash.String() == dbBlock.Hash {
			return depth, nil // Found divergence point
		}
		depth++
	}

	return depth, nil
}

// handleReorg removes all blocks above forkHeight and undoes their effect on outputs,
// address totals and network counters. It runs in one DB transaction, so a failure
// leaves the index unchanged.
//
// Rows are deleted permanently (Unscoped). Soft-deleted rows would keep occupying the
// unique indexes and block the replacement blocks and re-mined transactions.
func (s *Scanner) handleReorg(network string, forkHeight int64) error {
	log.Printf("[Scanner:%s] Rolling back blocks above height %d", network, forkHeight)

	var removedBlocks int
	err := db.DB.Transaction(func(dbTx *gorm.DB) error {
		// Unscoped also picks up rows soft-deleted by earlier versions of this rollback
		var blocks []models.Block
		if err := dbTx.Unscoped().Where("network = ? AND number > ?", network, forkHeight).Find(&blocks).Error; err != nil {
			return err
		}

		var indexedBlocks, removedTxs, supplyDelta int64
		for _, block := range blocks {
			if !block.DeletedAt.Valid {
				removedBlocks++
				if block.IsIndexed {
					indexedBlocks++
				}
			}

			var txs []models.Transaction
			if err := dbTx.Unscoped().Preload("Inputs").Preload("Outputs").
				Where("network = ? AND block_hash = ?", network, block.Hash).Find(&txs).Error; err != nil {
				return err
			}

			for _, tx := range txs {
				if !tx.DeletedAt.Valid {
					removedTxs++
				}
				delta, err := s.revertTransaction(dbTx, network, tx)
				if err != nil {
					return err
				}
				supplyDelta += delta
			}

			if err := dbTx.Unscoped().Where("network = ? AND block_hash = ?", network, block.Hash).
				Delete(&models.Transaction{}).Error; err != nil {
				return err
			}
		}

		if err := dbTx.Unscoped().Where("network = ? AND number > ?", network, forkHeight).
			Delete(&models.Block{}).Error; err != nil {
			return err
		}

		return dbTx.Model(&models.Network{}).Where("symbol = ?", network).Updates(map[string]interface{}{
			"block_count":        gorm.Expr("GREATEST(block_count - ?, 0)", indexedBlocks),
			"tx_count":           gorm.Expr("GREATEST(tx_count - ?, 0)", removedTxs),
			"circulating_supply": gorm.Expr("circulating_supply - ?", supplyDelta),
		}).Error
	})
	if err != nil {
		return err
	}

	log.Printf("[Scanner:%s] Rollback complete. Removed %d blocks.", network, removedBlocks)
	return nil
}

// revertTransaction undoes processTransactionFromRaw for one transaction: it releases the
// outputs it spent, reverses its address changes and deletes its inputs and outputs.
// Returns the net amount the transaction had added to address balances.
func (s *Scanner) revertTransaction(dbTx *gorm.DB, network string, tx models.Transaction) (int64, error) {
	deltas := make(map[string]int64)
	for _, in := range tx.Inputs {
		if in.Address != "" {
			deltas[in.Address] -= in.Value
		}
		if err := dbTx.Model(&models.TransactionOutput{}).
			Where("tx_hash = ? AND vout_index = ? AND network = ? AND spent_by_tx_hash = ?", in.PrevTxHash, in.PrevVoutIndex, network, tx.Hash).
			Updates(map[string]interface{}{"is_spent": false, "spent_by_tx_hash": ""}).Error; err != nil {
			return 0, err
		}
	}
	for _, out := range tx.Outputs {
		if out.Address != "" {
			deltas[out.Address] += out.Value
		}
	}

	// Mirrors updateAddressBalance, which records the net change per address
	var total int64
	for addr, delta := range deltas {
		if delta == 0 {
			continue
		}
		total += delta
		updates := map[string]interface{}{
			"balance":  gorm.Expr("balance - ?", delta),
			"tx_count": gorm.Expr("GREATEST(tx_count - 1, 0)"),
		}
		if delta > 0 {
			updates["total_received"] = gorm.Expr("total_received - ?", delta)
		} else {
			updates["total_sent"] = gorm.Expr("total_sent - ?", -delta)
		}
		if err := dbTx.Model(&models.Address{}).Where("address = ? AND network = ?", addr, network).
			Updates(updates).Error; err != nil {
			return 0, err
		}
	}

	if err := dbTx.Where("tx_hash = ? AND network = ?", tx.Hash, network).Delete(&models.TransactionInput{}).Error; err != nil {
		return 0, err
	}
	return total, dbTx.Where("tx_hash = ? AND network = ?", tx.Hash, network).Delete(&models.TransactionOutput{}).Error
}

// repairMissingBlocks re-indexes blocks flagged as not fully indexed.
func (s *Scanner) repairMissingBlocks(network string) {
	var blocks []models.Block
	db.DB.Where("network = ? AND is_indexed = ?", network, false).
		Limit(5).Order("number desc").Find(&blocks)

	for _, b := range blocks {
		hash, _ := chainhash.NewHashFromStr(b.Hash)

		var blockVerboseTx *btcjson.GetBlockVerboseTxResult
		var rawBlock map[string]interface{}
		var err error

		isLegacy, _ := s.legacyNet.Load(network)
		if isLegacy != true {
			blockVerboseTx, err = s.rpc.GetBlockVerboseTx(network, hash)
			if err == nil {
				rawBlock, _ = s.rpc.GetRawBlockVerboseTx(network, hash)
			}
		} else {
			err = fmt.Errorf("legacy node")
		}

		if err != nil {
			blockVerbose, errFallback := s.rpc.GetBlockVerbose(network, hash)
			if errFallback != nil {
				log.Printf("[Repairer:%s] Failed to fetch block %d (fallback): %v", network, b.Number, errFallback)
				continue
			}
			s.ProcessBlockDetails(network, blockVerbose)
		} else {
			s.ProcessBlockDetailsTx(network, blockVerboseTx, rawBlock)
		}

		log.Printf("[Repairer:%s] Successfully re-indexed block #%d", network, b.Number)
	}
}

// ProcessBlockDetails indexes all transactions in a block using GetBlockVerboseResult (verbosity=1).
// This is the legacy method used by handleManualReindex. It fetches individual TXs via RPC.
func (s *Scanner) ProcessBlockDetails(network string, blockVerbose *btcjson.GetBlockVerboseResult) {
	if len(blockVerbose.Tx) == 0 {
		db.DB.Model(&models.Block{}).Where("network = ? AND hash = ?", network, blockVerbose.Hash).
			Update("is_indexed", true)
		return
	}

	// For legacy nodes: fetch each TX individually via GetRawTransactionVerbose
	// First, construct a dummy block blockVerboseTxResult just for the header info
	dummyBlock := &btcjson.GetBlockVerboseTxResult{
		Hash:          blockVerbose.Hash,
		Height:        blockVerbose.Height,
		Time:          blockVerbose.Time,
		PreviousHash:  blockVerbose.PreviousHash,
		MerkleRoot:    blockVerbose.MerkleRoot,
		Version:       blockVerbose.Version,
		Size:          blockVerbose.Size,
		Weight:        blockVerbose.Weight,
		Bits:          blockVerbose.Bits,
		Nonce:         uint32(blockVerbose.Nonce),
		Difficulty:    blockVerbose.Difficulty,
	}

	// Fetch all raw txs concurrently
	var rawTxs = make([]btcjson.TxRawResult, len(blockVerbose.Tx))
	var wg sync.WaitGroup
	var fetchErr error

	// Use a semaphore to limit concurrent RPC requests to prevent node overload
	sem := make(chan struct{}, 50)

	for i, txidStr := range blockVerbose.Tx {
		wg.Add(1)
		go func(index int, txid string) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()

			txhash, err := chainhash.NewHashFromStr(txid)
			if err != nil {
				log.Printf("[Scanner:%s] Invalid txid %s in block %s: %v", network, txid, blockVerbose.Hash, err)
				return
			}
			rawTx, err := s.rpc.GetRawTransactionVerbose(network, txhash)
			if err != nil {
				log.Printf("[Scanner:%s] Failed to fetch raw tx %s: %v", network, txid, err)
				fetchErr = err
				return
			}
			rawTxs[index] = *rawTx
		}(i, txidStr)
	}

	wg.Wait()

	if fetchErr != nil {
		log.Printf("[Scanner:%s] Error fetching txs for block %s, skipping for now", network, blockVerbose.Hash)
		return
	}

	// Filter out empty txs if any failed
	var validTxs []btcjson.TxRawResult
	for _, tx := range rawTxs {
		if tx.Txid != "" {
			validTxs = append(validTxs, tx)
		}
	}

	dummyBlock.Tx = validTxs

	// Process using the shared logic
	s.ProcessBlockDetailsTx(network, dummyBlock, nil)
}

// ProcessBlockDetailsTx indexes all transactions from a GetBlockVerboseTxResult (verbosity=2).
// All TX data is already in the response — no additional RPC calls needed.
func (s *Scanner) ProcessBlockDetailsTx(network string, block *btcjson.GetBlockVerboseTxResult, rawBlock map[string]interface{}) {
	// Check if block was already fully indexed to avoid double-counting counters
	var existingBlock models.Block
	alreadyIndexed := false
	if db.DB.Where("network = ? AND hash = ?", network, block.Hash).First(&existingBlock).Error == nil {
		alreadyIndexed = existingBlock.IsIndexed
	}

	tx := db.DB.Begin()
	defer tx.Rollback()

	if len(block.Tx) == 0 {
		tx.Model(&models.Block{}).Where("network = ? AND hash = ?", network, block.Hash).
			Update("is_indexed", true)
		tx.Commit()
		if !alreadyIndexed {
			db.DB.Model(&models.Network{}).Where("symbol = ?", network).Update("block_count", gorm.Expr("block_count + 1"))
		}
		return
	}

	// Build a map of all outputs in this block for resolving inputs within the same block.
	// Key: "txid:vout_index"
	blockOutputMap := make(map[string]*btcjson.Vout)
	for i := range block.Tx {
		for j := range block.Tx[i].Vout {
			key := fmt.Sprintf("%s:%d", block.Tx[i].Txid, block.Tx[i].Vout[j].N)
			blockOutputMap[key] = &block.Tx[i].Vout[j]
		}
	}

	// Extract raw transactions map for easier lookup if rawBlock is available
	var rawTxsMap map[string]map[string]interface{}
	if rawBlock != nil {
		if txs, ok := rawBlock["tx"].([]interface{}); ok {
			rawTxsMap = make(map[string]map[string]interface{}, len(txs))
			for _, t := range txs {
				if m, ok := t.(map[string]interface{}); ok {
					if txid, ok := m["txid"].(string); ok {
						rawTxsMap[txid] = m
					}
				}
			}
		}
	}

	for _, rawTx := range block.Tx {
		s.processTransactionFromRaw(tx, network, &rawTx, block, blockOutputMap, rawTxsMap)
	}

	// Mark block as fully indexed
	tx.Model(&models.Block{}).Where("network = ? AND hash = ?", network, block.Hash).
		Update("is_indexed", true)

	tx.Commit()

	// Increment cached counters on the network (only for newly-indexed blocks)
	if !alreadyIndexed {
		db.DB.Model(&models.Network{}).Where("symbol = ?", network).Updates(map[string]interface{}{
			"block_count": gorm.Expr("block_count + 1"),
			"tx_count":    gorm.Expr("tx_count + ?", len(block.Tx)),
		})

		// Push live event to SSE subscribers
		events.DefaultHub.PublishBlock(network, events.BlockEvent{
			Network: network,
			Number:  block.Height,
			Hash:    block.Hash,
			TxCount: len(block.Tx),
			Time:    block.Time,
			Size:    int32(block.Size),
		})
	}
}

// processTransactionFromRaw indexes a single transaction from the raw TX data already in the block response.
func (s *Scanner) processTransactionFromRaw(dbTx *gorm.DB, network string, rawTx *btcjson.TxRawResult, block *btcjson.GetBlockVerboseTxResult, blockOutputMap map[string]*btcjson.Vout, rawTxsMap map[string]map[string]interface{}) {
	txid := rawTx.Txid

	// Check if TX already exists to avoid re-processing
	var existingTx models.Transaction
	checkResult := dbTx.Where("hash = ? AND network = ?", txid, network).First(&existingTx)
	if checkResult.Error == nil && existingTx.ID != 0 {
		return // Already indexed, skip
	}

	var totalInputSat int64
	var isCoinbase bool
	var inputsToInsert []models.TransactionInput
	var outputsToInsert []models.TransactionOutput
	var balancesToUpdate = make(map[string]int64)

	// Prepare inputs
	for _, vin := range rawTx.Vin {
		if vin.IsCoinBase() {
			isCoinbase = true
			continue
		}

		var valueSat int64
		var addrStr string

		// Strategy 1: Look in the blockOutputMap (same-block outputs)
		key := fmt.Sprintf("%s:%d", vin.Txid, vin.Vout)
		if prevVout, ok := blockOutputMap[key]; ok {
			valueSat = btcToSatoshi(prevVout.Value)
			addrStr = s.extractAddressFromVout(prevVout, vin.Txid, vin.Vout, rawTxsMap)
		} else {
			// Strategy 2: Look in the DB (already indexed output)
			var prevOutput models.TransactionOutput
			dbResult := dbTx.Where("tx_hash = ? AND vout_index = ? AND network = ?", vin.Txid, vin.Vout, network).First(&prevOutput)
			if dbResult.Error == nil {
				valueSat = prevOutput.Value
				addrStr = prevOutput.Address
			} else {
				// Strategy 3: RPC fallback — fetch the previous tx directly
				valueSat, addrStr = s.resolveInputViaRPC(network, vin.Txid, vin.Vout, txid)
			}
		}

		totalInputSat += valueSat

		inputsToInsert = append(inputsToInsert, models.TransactionInput{
			TxHash:        txid,
			PrevTxHash:    vin.Txid,
			PrevVoutIndex: vin.Vout,
			Address:       addrStr,
			Value:         valueSat,
			Network:       network,
		})

		if addrStr != "" {
			balancesToUpdate[addrStr] -= valueSat
		}
	}

	// Prepare outputs — fetch raw tx data once (cached) for address fallback
	var rawTxMap map[string]interface{}
	if rawTxsMap != nil {
		rawTxMap = rawTxsMap[txid]
	}

	var totalOutputSat int64
	for _, vout := range rawTx.Vout {
		valueSat := btcToSatoshi(vout.Value)
		totalOutputSat += valueSat

		addrStr := ""
		if len(vout.ScriptPubKey.Addresses) > 0 {
			addrStr = vout.ScriptPubKey.Addresses[0]
		}

		// Fallback 1: Check raw block JSON for singular 'address' field
		if addrStr == "" && rawTxMap != nil {
			addrStr = s.extractAddressFromRawVout(rawTxMap, vout.N)
		}

		// Fallback 2: Query the individual transaction via RPC (once per tx, cached)
		if addrStr == "" {
			if rawTxMap == nil {
				// Fetch once and cache for all remaining vouts
				txh, _ := chainhash.NewHashFromStr(txid)
				if fetched, err := s.rpc.GetRawTransactionVerboseAsMap(network, txh); err == nil {
					rawTxMap = fetched
				}
			}
			if rawTxMap != nil {
				addrStr = s.extractAddressFromRawVout(rawTxMap, vout.N)
			}
		}

		outputsToInsert = append(outputsToInsert, models.TransactionOutput{
			TxHash:     txid,
			VoutIndex:  vout.N,
			Address:    addrStr,
			Value:      valueSat,
			Network:    network,
			ScriptType: vout.ScriptPubKey.Type,
		})

		if addrStr != "" {
			balancesToUpdate[addrStr] += valueSat
		}
	}

	// Calculate fee
	var feeSat int64
	if !isCoinbase {
		feeSat = totalInputSat - totalOutputSat
		if feeSat < 0 {
			feeSat = 0
		}
	}

	// 1. Create transaction record FIRST (to satisfy foreign key constraints)
	txObj := models.Transaction{
		Hash:        txid,
		BlockHash:   block.Hash,
		BlockHeight: block.Height,
		Timestamp:   block.Time,
		Network:     network,
		Size:        int32(rawTx.Size),
		Weight:      int32(rawTx.Weight),
		Version:     int32(rawTx.Version),
		Fee:         feeSat,
		TotalInput:  totalInputSat,
		TotalOutput: totalOutputSat,
		IsCoinbase:  isCoinbase,
		InputCount:  len(rawTx.Vin),
		OutputCount: len(rawTx.Vout),
	}
	dbTx.Where("hash = ? AND network = ?", txid, network).Attrs(txObj).FirstOrCreate(&txObj)

	// 2. Insert inputs and mark previous outputs as spent
	if len(inputsToInsert) > 0 {
		dbTx.Create(&inputsToInsert)
		for _, in := range inputsToInsert {
			dbTx.Model(&models.TransactionOutput{}).
				Where("tx_hash = ? AND vout_index = ? AND network = ?", in.PrevTxHash, in.PrevVoutIndex, network).
				Updates(map[string]interface{}{
					"is_spent":         true,
					"spent_by_tx_hash": txid,
				})
		}
	}

	// 3. Insert outputs
	if len(outputsToInsert) > 0 {
		dbTx.Create(&outputsToInsert)
	}

	// 4. Update address balances
	for addr, delta := range balancesToUpdate {
		if delta != 0 {
			s.updateAddressBalance(dbTx, network, addr, delta, block.Time)
		}
	}
}

// updateAddressBalance atomically updates an address's balance, using upsert.
// Returns true if a new address row was created.
func (s *Scanner) updateAddressBalance(dbTx *gorm.DB, network, addrStr string, deltaSat int64, blockTime int64) bool {
	var addr models.Address
	result := dbTx.Where("address = ? AND network = ?", addrStr, network).First(&addr)

	if result.Error == gorm.ErrRecordNotFound {
		received := int64(0)
		sent := int64(0)
		if deltaSat > 0 {
			received = deltaSat
		} else {
			sent = -deltaSat
		}
		newAddr := models.Address{
			Address:       addrStr,
			Network:       network,
			Balance:       deltaSat,
			TotalReceived: received,
			TotalSent:     sent,
			TxCount:       1,
			FirstSeenAt:   blockTime,
			LastSeenAt:    blockTime,
		}
		dbTx.Create(&newAddr)
		// Increment cached addr_count and circulating_supply
		db.DB.Model(&models.Network{}).Where("symbol = ?", network).Updates(map[string]interface{}{
			"addr_count":          gorm.Expr("addr_count + 1"),
			"circulating_supply":  gorm.Expr("circulating_supply + ?", deltaSat),
		})
		return true
	} else if result.Error == nil {
		updates := map[string]interface{}{
			"balance":      gorm.Expr("balance + ?", deltaSat),
			"tx_count":     gorm.Expr("tx_count + 1"),
			"last_seen_at": blockTime,
		}
		if deltaSat > 0 {
			updates["total_received"] = gorm.Expr("total_received + ?", deltaSat)
		} else {
			updates["total_sent"] = gorm.Expr("total_sent + ?", -deltaSat)
		}
		dbTx.Model(&addr).Updates(updates)
		// Update circulating supply for existing address
		if deltaSat != 0 {
			db.DB.Model(&models.Network{}).Where("symbol = ?", network).
				Update("circulating_supply", gorm.Expr("circulating_supply + ?", deltaSat))
		}
		return false
	}
	return false
}

// extractAddressFromVout extracts the address from a btcjson.Vout, falling back to raw JSON.
func (s *Scanner) extractAddressFromVout(vout *btcjson.Vout, prevTxid string, voutIndex uint32, rawTxsMap map[string]map[string]interface{}) string {
	// Try the standard btcd struct first
	if len(vout.ScriptPubKey.Addresses) > 0 {
		return vout.ScriptPubKey.Addresses[0]
	}
	// Try the raw block JSON
	if rawTxsMap != nil {
		if rawTx, ok := rawTxsMap[prevTxid]; ok {
			if addr := s.extractAddressFromRawVout(rawTx, voutIndex); addr != "" {
				return addr
			}
		}
	}
	return ""
}

// extractAddressFromRawVout extracts address from a raw JSON transaction map at the given vout index.
func (s *Scanner) extractAddressFromRawVout(rawTxMap map[string]interface{}, voutIndex uint32) string {
	vouts, ok := rawTxMap["vout"].([]interface{})
	if !ok || int(voutIndex) >= len(vouts) {
		return ""
	}
	vo, ok := vouts[voutIndex].(map[string]interface{})
	if !ok {
		return ""
	}
	spk, ok := vo["scriptPubKey"].(map[string]interface{})
	if !ok {
		return ""
	}
	// Try singular 'address' field (modern nodes)
	if addr, ok := spk["address"].(string); ok {
		return addr
	}
	// Try plural 'addresses' array (older nodes)
	if addrs, ok := spk["addresses"].([]interface{}); ok && len(addrs) > 0 {
		if a, ok := addrs[0].(string); ok {
			return a
		}
	}
	return ""
}

// resolveInputViaRPC fetches a previous transaction via RPC to resolve input value and address.
// Uses the raw JSON RPC call to handle modern 'address' field format.
func (s *Scanner) resolveInputViaRPC(network, prevTxid string, voutIndex uint32, spendingTxid string) (int64, string) {
	prevTxHash, err := chainhash.NewHashFromStr(prevTxid)
	if err != nil {
		return 0, ""
	}

	// Try raw JSON first (handles modern address format)
	rawTx, err := s.rpc.GetRawTransactionVerboseAsMap(network, prevTxHash)
	if err != nil {
		log.Printf("[Scanner:%s] Cannot resolve input %s:%d for tx %s: %v", network, prevTxid, voutIndex, spendingTxid, err)
		return 0, ""
	}

	vouts, ok := rawTx["vout"].([]interface{})
	if !ok || int(voutIndex) >= len(vouts) {
		return 0, ""
	}

	vo, ok := vouts[voutIndex].(map[string]interface{})
	if !ok {
		return 0, ""
	}

	// Extract value
	var valueSat int64
	if v, ok := vo["value"].(float64); ok {
		valueSat = btcToSatoshi(v)
	}

	// Extract address
	addrStr := s.extractAddressFromRawVout(rawTx, voutIndex)

	return valueSat, addrStr
}
