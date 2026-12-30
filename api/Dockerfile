FROM rust:1.99-slim-trixie AS build
WORKDIR /app
# C toolchain for the TLS library.
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock ./
# Build dependencies alone first, so code changes don't rebuild them.
RUN mkdir src && echo 'fn main() {}' > src/main.rs && touch src/lib.rs && cargo build --release --locked && rm -rf src
COPY src src
COPY migrations migrations
RUN touch src/main.rs src/lib.rs && cargo build --release --locked

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* && useradd --system capture
COPY --from=build /app/target/release/capture-api /usr/local/bin/
USER capture
CMD ["capture-api"]
