package blockchain

import (
	"encoding/json"
	"fmt"
	"log"
	"sync"

	"btc-explorer/backend/internal/models"
	"github.com/btcsuite/btcd/btcjson"
	"github.com/btcsuite/btcd/chaincfg/chainhash"
	"github.com/btcsuite/btcd/rpcclient"
)

type MultiChainClient struct {
	clients sync.Map // map[string]*rpcclient.Client
}

func NewMultiChainClient() *MultiChainClient {
	return &MultiChainClient{}
}

func (m *MultiChainClient) RegisterNetwork(net models.Network) error {
	connConfig := &rpcclient.ConnConfig{
		Host:         fmt.Sprintf("%s:%s", net.RpcHost, net.RpcPort),
		User:         net.RpcUser,
		Pass:         net.RpcPass,
		HTTPPostMode: true,
		DisableTLS:   true,
	}

	client, err := rpcclient.New(connConfig, nil)
	if err != nil {
		return fmt.Errorf("failed to connect to %s RPC: %v", net.Symbol, err)
	}

	m.clients.Store(net.Symbol, client)
	log.Printf("Successfully registered network: %s (%s)", net.Name, net.Symbol)
	return nil
}

func (m *MultiChainClient) UnregisterNetwork(symbol string) {
	if client, ok := m.clients.Load(symbol); ok {
		client.(*rpcclient.Client).Shutdown()
		m.clients.Delete(symbol)
		log.Printf("Unregistered network: %s", symbol)
	}
}

func (m *MultiChainClient) GetLatestBlockCount(network string) (int64, error) {
	client := m.getClient(network)
	if client == nil {
		return 0, fmt.Errorf("client not initialized for %s", network)
	}
	return client.GetBlockCount()
}

func (m *MultiChainClient) GetBlockHash(network string, height int64) (*chainhash.Hash, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized")
	}
	return client.GetBlockHash(height)
}

func (m *MultiChainClient) GetBlockVerbose(network string, hash *chainhash.Hash) (*btcjson.GetBlockVerboseResult, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized")
	}

	// Try the standard btcd way first (sends integer 1)
	res, err := client.GetBlockVerbose(hash)
	if err == nil {
		return res, nil
	}

	// Fallback for very old nodes (pre-0.15) that strictly require a boolean true
	rawRes, errFallback := client.RawRequest("getblock", []json.RawMessage{
		json.RawMessage(fmt.Sprintf(`"%s"`, hash.String())),
		json.RawMessage(`true`),
	})
	if errFallback != nil {
		return nil, errFallback
	}

	var blockVerbose btcjson.GetBlockVerboseResult
	if err := json.Unmarshal(rawRes, &blockVerbose); err != nil {
		return nil, err
	}
	return &blockVerbose, nil
}

func (m *MultiChainClient) GetBlockVerboseTx(network string, hash *chainhash.Hash) (*btcjson.GetBlockVerboseTxResult, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized")
	}
	return client.GetBlockVerboseTx(hash)
}

func (m *MultiChainClient) GetRawTransactionVerbose(network string, hash *chainhash.Hash) (*btcjson.TxRawResult, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized")
	}
	return client.GetRawTransactionVerbose(hash)
}

func (m *MultiChainClient) GetRawTransactionVerboseAsMap(network string, hash *chainhash.Hash) (map[string]interface{}, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized")
	}

	res, err := client.RawRequest("getrawtransaction", []json.RawMessage{
		json.RawMessage(fmt.Sprintf("\"%s\"", hash.String())),
		json.RawMessage("1"),
	})
	if err != nil {
		return nil, err
	}

	var result map[string]interface{}
	if err := json.Unmarshal(res, &result); err != nil {
		return nil, err
	}
	return result, nil
}

func (m *MultiChainClient) GetRawBlockVerboseTx(network string, hash *chainhash.Hash) (map[string]interface{}, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized")
	}

	// Use RawRequest to get the full JSON response
	res, err := client.RawRequest("getblock", []json.RawMessage{
		json.RawMessage(fmt.Sprintf("\"%s\"", hash.String())),
		json.RawMessage("2"),
	})
	if err != nil {
		return nil, err
	}

	var result map[string]interface{}
	if err := json.Unmarshal(res, &result); err != nil {
		return nil, err
	}
	return result, nil
}

func (m *MultiChainClient) getClient(network string) *rpcclient.Client {
	if val, ok := m.clients.Load(network); ok {
		return val.(*rpcclient.Client)
	}
	return nil
}

// GetRawMempool returns the list of transaction hashes in the mempool.
func (m *MultiChainClient) GetRawMempool(network string) ([]string, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized for %s", network)
	}
	res, err := client.RawRequest("getrawmempool", nil)
	if err != nil {
		return nil, err
	}
	var txids []string
	if err := json.Unmarshal(res, &txids); err != nil {
		return nil, err
	}
	return txids, nil
}

// GetMiningInfo returns mining-related info (difficulty, hashrate, etc).
func (m *MultiChainClient) GetMiningInfo(network string) (map[string]interface{}, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized for %s", network)
	}
	res, err := client.RawRequest("getmininginfo", nil)
	if err != nil {
		return nil, err
	}
	var result map[string]interface{}
	if err := json.Unmarshal(res, &result); err != nil {
		return nil, err
	}
	return result, nil
}

// GetPeerInfo returns connected peer details.
func (m *MultiChainClient) GetPeerInfo(network string) ([]map[string]interface{}, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized for %s", network)
	}
	res, err := client.RawRequest("getpeerinfo", nil)
	if err != nil {
		return nil, err
	}
	var result []map[string]interface{}
	if err := json.Unmarshal(res, &result); err != nil {
		return nil, err
	}
	return result, nil
}

// GetNetworkInfo returns general network info (version, subversion, connections, etc).
func (m *MultiChainClient) GetNetworkInfo(network string) (map[string]interface{}, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized for %s", network)
	}
	res, err := client.RawRequest("getnetworkinfo", nil)
	if err != nil {
		return nil, err
	}
	var result map[string]interface{}
	if err := json.Unmarshal(res, &result); err != nil {
		return nil, err
	}
	return result, nil
}

// GetMempoolEntry returns details about a specific mempool transaction.
func (m *MultiChainClient) GetMempoolEntry(network string, txid string) (map[string]interface{}, error) {
	client := m.getClient(network)
	if client == nil {
		return nil, fmt.Errorf("client not initialized for %s", network)
	}
	res, err := client.RawRequest("getmempoolentry", []json.RawMessage{
		json.RawMessage(fmt.Sprintf(`"%s"`, txid)),
	})
	if err != nil {
		return nil, err
	}
	var result map[string]interface{}
	if err := json.Unmarshal(res, &result); err != nil {
		return nil, err
	}
	return result, nil
}
