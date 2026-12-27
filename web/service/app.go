package main

import (
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/vearutop/statigz"
)

const (
	immutable  = "public, max-age=31536000, immutable"
	revalidate = "no-cache"
)

type App struct {
	dir    string
	log    *slog.Logger
	mu     sync.Mutex
	server http.Handler
	built  time.Time
}

func NewApp(dir string, log *slog.Logger) *App {
	return &App{dir: dir, log: log}
}

func (a *App) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	server, ok := a.installed()
	if !ok {
		http.Error(w, "The app is missing from this device. Install the ground station again on the Extensions page.", http.StatusNotFound)
		return
	}
	w.Header().Set("Cache-Control", cacheControl(r.URL.Path))
	server.ServeHTTP(w, r)
}

func (a *App) installed() (http.Handler, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	index, err := os.Stat(filepath.Join(a.dir, "index.html"))
	if err != nil {
		return nil, false
	}
	if a.server != nil && index.ModTime().Equal(a.built) {
		return a.server, true
	}
	fsys, ok := os.DirFS(a.dir).(fs.ReadDirFS)
	if !ok {
		return nil, false
	}
	a.server, a.built = statigz.FileServer(fsys), index.ModTime()
	a.log.Info("serving the app", "dir", a.dir, "built", a.built)
	return a.server, true
}

func cacheControl(path string) string {
	if strings.HasPrefix(path, "/assets/") {
		return immutable
	}
	return revalidate
}
