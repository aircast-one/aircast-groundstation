package main

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"
)

const (
	appDir          = "/usr/share/aircast-groundstation"
	fightFlag       = "/boot/firmware/aircast-fight-mode"
	defaultCore     = "http://127.0.0.1:80"
	headerTimeout   = 10 * time.Second
	shutdownTimeout = 2 * time.Second
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stderr, nil)).With("component", "aircast-groundstation")
	do := run
	if len(os.Args) > 1 && os.Args[1] == "import-settings" {
		do = func(*slog.Logger) error { return importSettings(os.Stdin, os.Stdout) }
	}
	if err := do(log); err != nil {
		log.Error("the ground station stopped", "err", err)
		os.Exit(1)
	}
}

func importSettings(ini io.Reader, out io.Writer) error {
	text, err := io.ReadAll(ini)
	if err != nil {
		return err
	}
	return json.NewEncoder(out).Encode(settingsText{Text: string(text)})
}

func run(log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	core, err := url.Parse(cmp.Or(os.Getenv("AIRCASTD_API"), defaultCore))
	if err != nil {
		return err
	}
	runtimeDir := os.Getenv("RUNTIME_DIRECTORY")
	if runtimeDir == "" {
		return errors.New("RUNTIME_DIRECTORY is not set")
	}
	state := stateDir(fightFlag, runtimeDir, os.Getenv("STATE_DIRECTORY"))
	if state == "" {
		return errors.New("STATE_DIRECTORY is not set")
	}
	handler := Handler(Config{
		App:      cmp.Or(os.Getenv("GROUNDSTATION_APP"), appDir),
		State:    state,
		Core:     core,
		Hostname: os.Hostname,
		Log:      log,
	})
	return serve(ctx, filepath.Join(runtimeDir, "api.sock"), handler)
}

func stateDir(flag, runtimeDir, saved string) string {
	if _, err := os.Stat(flag); !errors.Is(err, fs.ErrNotExist) {
		return filepath.Join(runtimeDir, "state")
	}
	return saved
}

func serve(ctx context.Context, socket string, handler http.Handler) error {
	if err := os.Remove(socket); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	lis, err := (&net.ListenConfig{}).Listen(ctx, "unix", socket)
	if err != nil {
		return err
	}
	srv := &http.Server{Handler: handler, ReadHeaderTimeout: headerTimeout, BaseContext: func(net.Listener) context.Context { return ctx }}
	stopped := make(chan struct{})
	context.AfterFunc(ctx, func() {
		defer close(stopped)
		wait, cancel := context.WithTimeout(context.WithoutCancel(ctx), shutdownTimeout)
		defer cancel()
		_ = srv.Shutdown(wait)
	})
	if err := srv.Serve(lis); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	<-stopped
	return nil
}
