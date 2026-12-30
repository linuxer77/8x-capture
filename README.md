# 8x Capture

A browser screen recorder for developers sharing private walkthroughs.

**Status:** the foundation runs locally. Recording is not built yet. See [ROADMAP.md](ROADMAP.md).

## Run it

You need Docker, Rust 1.99 or newer, Node 24 or newer, and Chrome for the browser tests.

```bash
./dev      # database, storage, API and website at http://localhost:3000
./check    # every check: secrets, Rust, website and real-browser tests
./types    # after changing the API: regenerate the website's types
```

`./dev` creates local keys in `api/.env`. That file is never committed.

## Read more

- [SPEC.md](SPEC.md): what it does and why
- [ARCHITECTURE.md](ARCHITECTURE.md): how it is built, with the tradeoffs
- [DESIGN.md](DESIGN.md): how it looks and behaves
- [design/brand/README.md](design/brand/README.md): the brand
