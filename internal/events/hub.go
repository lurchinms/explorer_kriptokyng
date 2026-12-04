package events

import (
	"encoding/json"
	"log"
	"sync"
)

// BlockEvent carries minimal new-block data pushed to SSE clients.
type BlockEvent struct {
	Network  string `json:"network"`
	Number   int64  `json:"number"`
	Hash     string `json:"hash"`
	TxCount  int    `json:"tx_count"`
	Time     int64  `json:"timestamp"`
	Size     int32  `json:"size"`
}

// Hub is a simple pub/sub broker for per-network SSE streams.
type Hub struct {
	mu          sync.RWMutex
	subscribers map[string]map[chan []byte]struct{} // network -> set of channels
}

var DefaultHub = &Hub{
	subscribers: make(map[string]map[chan []byte]struct{}),
}

// Subscribe returns a channel that receives JSON events for the given network.
// The caller is responsible for closing the channel and calling Unsubscribe.
func (h *Hub) Subscribe(network string) chan []byte {
	ch := make(chan []byte, 64)
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.subscribers[network] == nil {
		h.subscribers[network] = make(map[chan []byte]struct{})
	}
	h.subscribers[network][ch] = struct{}{}
	return ch
}

// Unsubscribe removes a subscriber channel.
func (h *Hub) Unsubscribe(network string, ch chan []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if subs, ok := h.subscribers[network]; ok {
		delete(subs, ch)
		close(ch)
	}
}

// PublishBlock sends a block event to all subscribers of the given network.
func (h *Hub) PublishBlock(network string, evt BlockEvent) {
	data, err := json.Marshal(evt)
	if err != nil {
		log.Printf("[Events] Marshal error: %v", err)
		return
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for ch := range h.subscribers[network] {
		select {
		case ch <- data:
		default:
			// Drop if subscriber is too slow
		}
	}
}
