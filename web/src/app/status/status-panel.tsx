"use client";

import { CircleCheck, CircleX } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/button";
import { api, type Status } from "@/lib/api";

type Result = { kind: "ok"; status: Status } | { kind: "error"; message: string };

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });

async function load(): Promise<Result> {
  try {
    const { data, error } = await api.GET("/v1/status", { cache: "no-store" });
    if (data) return { kind: "ok", status: data };
    if (error?.message) return { kind: "error", message: error.message };
  } catch {
    // Covers no connection, and a proxy error page that isn't JSON.
  }
  return { kind: "error", message: "The API didn’t answer. Check that it’s running, then try again." };
}

export function StatusPanel() {
  const [result, setResult] = useState<Result>();
  const [checking, setChecking] = useState(true);

  const check = useCallback(async () => {
    setChecking(true);
    setResult(await load());
    setChecking(false);
  }, []);

  useEffect(() => {
    let current = true;
    load().then((next) => {
      if (!current) return;
      setResult(next);
      setChecking(false);
    });
    return () => {
      current = false;
    };
  }, []);

  return (
    <>
      <div className="mt-6 min-h-56" aria-live="polite" aria-busy={checking}>
        {!result && <p className="text-text-2">Checking…</p>}
        {result?.kind === "error" && (
          <p className="flex gap-3 text-danger" role="alert">
            <CircleX aria-hidden size={20} strokeWidth={1.5} className="mt-px shrink-0" />
            {result.message}
          </p>
        )}
        {result?.kind === "ok" && <Details status={result.status} />}
      </div>
      <Button className="mt-6" onClick={check} disabled={checking}>
        {checking ? "Checking…" : "Check again"}
      </Button>
    </>
  );
}

function Details({ status }: { status: Status }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
      <Row label="Database" value={<HealthLabel health={status.database} />} />
      <Row label="Video storage" value={<HealthLabel health={status.storage} />} />
      <Row label="API version" value={<span className="font-mono text-small">{status.version}</span>} />
      <Row label="Last started" value={dateTime.format(new Date(status.started_at))} />
      <Row
        label="Times started"
        value={<span className="font-mono text-small">{status.starts.toLocaleString()}</span>}
      />
    </dl>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-6 py-2">
      <dt className="text-text-2">{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}

function HealthLabel({ health }: { health: Status["database"] }) {
  const ok = health === "ok";
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <span className={`inline-flex items-center gap-2 ${ok ? "text-success" : "text-danger"}`}>
      <Icon aria-hidden size={16} strokeWidth={1.5} />
      {ok ? "Connected" : "Not reachable"}
    </span>
  );
}
