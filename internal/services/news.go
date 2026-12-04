package services

import (
	"log"
	"sort"
	"sync"
	"time"

	"github.com/mmcdole/gofeed"
)

type NewsItem struct {
	Title       string    `json:"title"`
	Link        string    `json:"link"`
	Description string    `json:"description"`
	PubDate     time.Time `json:"pub_date"`
	Source      string    `json:"source"`
	Image       string    `json:"image"`
}

type NewsService struct {
	items  []NewsItem
	mu     sync.RWMutex
	feeds  map[string]string
	fp     *gofeed.Parser
}

var (
	GlobalNewsService *NewsService
	once              sync.Once
)

func GetNewsService() *NewsService {
	once.Do(func() {
		GlobalNewsService = &NewsService{
			items: []NewsItem{},
			feeds: map[string]string{
				"CoinTelegraph": "https://cointelegraph.com/rss",
				"Decrypt":       "https://decrypt.co/feed",
				"Bitcoin.com":   "https://news.bitcoin.com/feed/",
			},
			fp: gofeed.NewParser(),
		}
		go GlobalNewsService.start()
	})
	return GlobalNewsService
}

func (s *NewsService) start() {
	s.update()
	ticker := time.NewTicker(30 * time.Minute)
	for range ticker.C {
		s.update()
	}
}

func (s *NewsService) update() {
	var allItems []NewsItem
	var mu sync.Mutex
	var wg sync.WaitGroup

	for source, url := range s.feeds {
		wg.Add(1)
		go func(src, u string) {
			defer wg.Done()
			feed, err := s.fp.ParseURL(u)
			if err != nil {
				log.Printf("[News] Failed to fetch %s: %v", src, err)
				return
			}

			for _, item := range feed.Items {
				var image string
				if item.Image != nil {
					image = item.Image.URL
				}
				if image == "" && len(item.Enclosures) > 0 {
					image = item.Enclosures[0].URL
				}
				// Decrypt often has featured image in extensions
				if image == "" {
					if media, ok := item.Extensions["media"]; ok {
						if content, ok := media["content"]; ok && len(content) > 0 {
							image = content[0].Attrs["url"]
						}
					}
				}

				pubDate := time.Now()
				if item.PublishedParsed != nil {
					pubDate = *item.PublishedParsed
				}

				mu.Lock()
				allItems = append(allItems, NewsItem{
					Title:       item.Title,
					Link:        item.Link,
					Description: item.Description,
					PubDate:     pubDate,
					Source:      src,
					Image:       image,
				})
				mu.Unlock()
			}
		}(source, url)
	}

	wg.Wait()

	// Sort by image presence first, then by date
	sort.Slice(allItems, func(i, j int) bool {
		hasImgI := allItems[i].Image != ""
		hasImgJ := allItems[j].Image != ""
		
		if hasImgI && !hasImgJ {
			return true
		}
		if !hasImgI && hasImgJ {
			return false
		}
		
		return allItems[i].PubDate.After(allItems[j].PubDate)
	})

	// Limit to 50 items
	if len(allItems) > 50 {
		allItems = allItems[:50]
	}

	s.mu.Lock()
	s.items = allItems
	s.mu.Unlock()
	log.Printf("[News] Updated %d news items", len(allItems))
}

func (s *NewsService) GetItems() []NewsItem {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.items
}
