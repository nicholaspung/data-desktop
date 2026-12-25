package database

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestInitializeUsesExactPathAndWaitsForLocks(t *testing.T) {
	path := filepath.Join(t.TempDir(), "Data Desktop", "DataDesktop.db")
	if err := Initialize(path); err != nil {
		t.Fatal(err)
	}
	defer Close()
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("database was not created at its exact path: %v", err)
	}

	writer, err := DB.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := writer.Exec("INSERT INTO datasets VALUES ('first', 'First', '', 'metric', '[]', ?, ?)", time.Now(), time.Now()); err != nil {
		t.Fatal(err)
	}
	released := make(chan error, 1)
	go func() {
		time.Sleep(300 * time.Millisecond)
		released <- writer.Commit()
	}()
	if _, err := DB.Exec("INSERT INTO datasets VALUES ('second', 'Second', '', 'metric', '[]', ?, ?)", time.Now(), time.Now()); err != nil {
		t.Fatalf("second write did not wait: %v", err)
	}
	if err := <-released; err != nil {
		t.Fatal(err)
	}
}
