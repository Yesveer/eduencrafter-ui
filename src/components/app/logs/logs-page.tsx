"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertOctagon, AlertTriangle, Download, Globe, Layers, Link2, Pause, Play, RefreshCw, ScrollText, ShieldAlert, Users, X } from "lucide-react";
import { adminApi, type Org } from "@/lib/admin-api";
import { logsApi, type LogEntry, type LogFilter, type LogKind, type LogSummary } from "@/lib/logs-api";
import { useSession } from "../session";
import { Badge, Button, DataTable, Modal, Notice, PageHeader, Pagination, SearchBox, Select, Stats, Tabs, Toolbar, usePaged, type Column } from "../kit";

/* ---------------- labels ---------------- */

const RANGES = [
  { value: "1h", label: "Last hour", ms: 3600e3 },
  { value: "24h", label: "Last 24 hours", ms: 86400e3 },
  { value: "7d", label: "Last 7 days", ms: 7 * 86400e3 },
  { value: "30d", label: "Last 30 days", ms: 30 * 86400e3 },
  { value: "all", label: "All time", ms: 0 },
];
const rangeFrom = (r: string) => {
  const ms = RANGES.find((x) => x.value === r)?.ms ?? 0;
  return ms ? new Date(Date.now() - ms).toISOString().replace(/\.\d{3}Z$/, "Z") : undefined;
};

const ACTIONS: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in",
  "auth.login_blocked": "Blocked sign-in",
  "auth.account_locked": "Account locked",
  "auth.signup": "Signed up",
  "auth.password_change": "Changed password",
  "auth.password_reset": "Reset password",
};
const verb = (a: string) => ACTIONS[a] ?? a.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const KIND_LABEL: Record<LogKind, string> = {
  activity: "Activity",
  request: "Request",
  security: "Security",
  system: "System",
};

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

function LevelBadge({ level }: { level: LogEntry["level"] }) {
  if (level === "error")
    return (
      <Badge tone="red">
        <AlertOctagon className="size-3" /> Error
      </Badge>
    );
  if (level === "warn")
    return (
      <Badge tone="accent">
        <AlertTriangle className="size-3" /> Warning
      </Badge>
    );
  return <Badge tone="muted">Info</Badge>;
}

function StatusPill({ status }: { status?: number }) {
  if (!status) return null;
  const tone = status >= 500 ? "text-red-600 dark:text-red-400" : status >= 400 ? "text-accent" : "text-emerald-600 dark:text-emerald-400";
  return <span className={`font-mono text-xs font-bold ${tone}`}>{status}</span>;
}

function EventCell({ e }: { e: LogEntry }) {
  if (e.kind === "request" && e.method) {
    return (
      <span className="flex min-w-0 items-center gap-2">
        <span className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] font-bold">{e.method}</span>
        <span className="truncate font-mono text-xs" title={e.path}>
          {e.path}
        </span>
        <StatusPill status={e.status} />
      </span>
    );
  }
  return (
    <span className="block min-w-0">
      <span className="font-semibold">{verb(e.action)}</span>
      {(e.target || e.message) && <span className="block max-w-md truncate text-xs text-muted">{[e.target, e.message].filter(Boolean).join(" · ")}</span>}
    </span>
  );
}

/* ---------------- page ---------------- */

type Tab = "all" | LogKind;

/**
 * Portal logs from the log-manager. Super administrators see every organization and platform-level
 * entries; organization admins (audit.view) see only their active organization — the server enforces it.
 */
export function LogsPage() {
  const { session } = useSession();
  const isSuper = session.isSuperAdmin;

  const [tab, setTab] = useState<Tab>("all");
  const [range, setRange] = useState("24h");
  const [level, setLevel] = useState("");
  const [service, setService] = useState("");
  const [status, setStatus] = useState("");
  const [orgId, setOrgId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [live, setLive] = useState(false);
  const [open, setOpen] = useState<LogEntry | null>(null);
  const [summary, setSummary] = useState<LogSummary | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState("");

  useEffect(() => {
    if (isSuper)
      adminApi
        .allOrgs()
        .then((d) => setOrgs(d.items))
        .catch(() => {});
  }, [isSuper]);
  const orgName = useMemo(() => new Map(orgs.map((o) => [o.id, o.name])), [orgs]);

  const showStatus = tab === "all" || tab === "request";
  const filter = (search?: string): LogFilter => ({
    from: rangeFrom(range),
    level,
    service,
    status: showStatus ? status : "",
    orgId: isSuper ? orgId : "",
    requestId,
    search,
  });

  const list = usePaged(
    (p) =>
      logsApi.list({
        ...filter(p.search),
        kind: tab === "all" ? "" : tab,
        page: p.page,
        limit: p.limit,
        sort: p.sort,
      }),
    {
      sort: "-time",
      limit: 20,
      deps: [tab, range, level, service, status, orgId, requestId],
    },
  );

  // the tiles and tab counts follow whatever the table just loaded
  const searchNow = list.search.trim();
  useEffect(() => {
    if (!list.data) return;
    logsApi
      .summary(filter(searchNow))
      .then(setSummary)
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh with each table load
  }, [list.data]);

  const { reload } = list;
  useEffect(() => {
    if (!live) return;
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [live, reload]);

  const doExport = async () => {
    setExporting(true);
    setExportErr("");
    try {
      await logsApi.export({
        ...filter(searchNow),
        kind: tab === "all" ? "" : tab,
      });
    } catch (e) {
      setExportErr((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const by = summary?.byKind;
  const tabs = [
    { key: "all", label: "All", count: summary?.total },
    { key: "activity", label: "Activity", count: by?.activity },
    { key: "security", label: "Security", count: by?.security },
    { key: "request", label: "Requests", count: by?.request },
    ...(by?.system ? [{ key: "system", label: "System", count: by.system }] : []),
  ];

  const cols: Column<LogEntry>[] = [
    {
      key: "time",
      label: "Time",
      sort: "time",
      render: (e) => <span className="whitespace-nowrap text-xs text-muted">{fmtTime(e.time)}</span>,
    },
    {
      key: "level",
      label: "Level",
      render: (e) => <LevelBadge level={e.level} />,
    },
    {
      key: "event",
      label: "Event",
      className: "max-w-[28rem]",
      render: (e) => <EventCell e={e} />,
    },
    {
      key: "who",
      label: "Who",
      render: (e) => <span className={e.actorName ? "font-semibold" : "text-muted"}>{e.actorName ?? (e.kind === "request" ? "Anonymous" : e.kind === "security" ? "Unknown" : "System")}</span>,
    },
    ...(isSuper
      ? [
          {
            key: "org",
            label: "Organization",
            render: (e: LogEntry) => <span className="text-sm text-muted">{e.orgId ? (orgName.get(e.orgId) ?? "—") : "Platform"}</span>,
          },
        ]
      : []),
    {
      key: "service",
      label: "Service",
      render: (e) => <span className="text-xs font-semibold uppercase tracking-wide text-muted">{e.service}</span>,
    },
    {
      key: "ip",
      label: "IP",
      render: (e) => <span className="font-mono text-xs text-muted">{e.ip ?? "—"}</span>,
    },
  ];

  const sub = isSuper ? "Everything happening across the portal: every organization and platform settings." : `Activity, sign-ins and requests in ${session.activeOrg?.name ?? "your organization"}.`;

  return (
    <div>
      <PageHeader
        title="Logs"
        sub={sub}
        icon={ScrollText}
        actions={
          <>
            <Button variant={live ? "primary" : "secondary"} icon={live ? Pause : Play} onClick={() => setLive((v) => !v)} aria-pressed={live}>
              {live ? "Live" : "Go live"}
            </Button>
            <Button variant="secondary" icon={RefreshCw} onClick={reload} loading={list.loading && !live}>
              Refresh
            </Button>
            <Button variant="secondary" icon={Download} onClick={doExport} loading={exporting}>
              Export CSV
            </Button>
          </>
        }
      />

      <Stats
        items={[
          {
            label: "Events",
            value: summary?.total ?? "—",
            icon: Layers,
            sub: RANGES.find((r) => r.value === range)?.label.toLowerCase(),
          },
          {
            label: "Errors",
            value: summary?.byLevel.error ?? "—",
            icon: AlertOctagon,
          },
          {
            label: "Warnings",
            value: summary?.byLevel.warn ?? "—",
            icon: ShieldAlert,
          },
          {
            label: "People active",
            value: summary?.people ?? "—",
            icon: Users,
          },
        ]}
      />

      <Tabs id="logs-tabs" tabs={tabs} value={tab} onChange={(k) => setTab(k as Tab)} />

      <div className="mt-4">
        {list.error && <Notice kind="error">{list.error}</Notice>}
        {exportErr && (
          <Notice kind="error" onClose={() => setExportErr("")}>
            {exportErr}
          </Notice>
        )}
        <Toolbar>
          <SearchBox value={list.search} onChange={list.setSearch} placeholder="Search action, person, path, IP…" />
          <div className="grid grid-cols-2 gap-3 sm:contents">
            <Select label="Time range" value={range} onChange={setRange} options={RANGES.map(({ value, label }) => ({ value, label }))} />
            <Select
              label="Level"
              value={level}
              onChange={setLevel}
              options={[
                { value: "", label: "All levels" },
                { value: "error", label: "Errors" },
                { value: "warn", label: "Warnings" },
                { value: "info", label: "Info" },
              ]}
            />
            {showStatus && (
              <Select
                label="Status"
                value={status}
                onChange={setStatus}
                options={[
                  { value: "", label: "Any status" },
                  { value: "2xx", label: "2xx success" },
                  { value: "4xx", label: "4xx client error" },
                  { value: "5xx", label: "5xx server error" },
                ]}
              />
            )}
            <Select label="Service" value={service} onChange={setService} options={[{ value: "", label: "All services" }, ...(summary?.services ?? []).map((s) => ({ value: s, label: s }))]} />
            {isSuper && (
              <Select
                label="Organization"
                value={orgId}
                onChange={setOrgId}
                options={[{ value: "", label: "All organizations" }, { value: "none", label: "Platform only" }, ...orgs.map((o) => ({ value: o.id, label: o.name }))]}
              />
            )}
          </div>
        </Toolbar>

        {requestId && (
          <div className="mb-3 flex items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 font-semibold text-brand">
              <Link2 className="size-3.5" /> Request <span className="font-mono">{requestId}</span>
              <button onClick={() => setRequestId("")} aria-label="Clear request filter" className="ml-1 rounded-full hover:text-fg">
                <X className="size-3.5" />
              </button>
            </span>
          </div>
        )}

        <DataTable
          cols={cols}
          rows={list.rows}
          rowKey={(e) => e.id}
          sort={list.sort}
          onSort={list.setSort}
          loading={list.loading}
          minWidth={isSuper ? 1040 : 900}
          onRowClick={setOpen}
          empty={list.search || level || status || service || requestId ? "No logs match these filters." : "No logs in this time range yet."}
        />
        {list.data && <Pagination page={list.page} pages={list.data.pages} total={list.data.total} limit={list.limit} onPage={list.setPage} onLimit={list.setLimit} />}
      </div>

      <LogDetail
        entry={open}
        orgName={open?.orgId ? (orgName.get(open.orgId) ?? (isSuper ? open.orgId : session.activeOrg?.name)) : "Platform"}
        onClose={() => setOpen(null)}
        onRequest={(id) => {
          setRequestId(id);
          setTab("all");
          setOpen(null);
        }}
      />
    </div>
  );
}

/* ---------------- detail ---------------- */

function LogDetail({ entry: e, orgName, onClose, onRequest }: { entry: LogEntry | null; orgName?: string; onClose: () => void; onRequest: (id: string) => void }) {
  const rows: [string, React.ReactNode][] = e
    ? (
        [
          [
            "Time",
            new Date(e.time).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "medium",
            }),
          ],
          ["Level", <LevelBadge key="l" level={e.level} />],
          ["Type", KIND_LABEL[e.kind]],
          ["Service", e.service],
          ["Organization", orgName],
          ["Person", e.actorName],
          ["Action", e.kind === "request" ? undefined : `${verb(e.action)} (${e.action})`],
          ["Target", e.target],
          ["Message", e.message],
          [
            "Request",
            e.method ? (
              <span key="r" className="font-mono text-xs">
                {e.method} {e.path}
              </span>
            ) : undefined,
          ],
          ["Status", e.status ? <StatusPill key="s" status={e.status} /> : undefined],
          ["Duration", e.method ? `${e.durationMs ?? 0} ms` : undefined],
          [
            "IP address",
            e.ip ? (
              <span key="ip" className="font-mono text-xs">
                {e.ip}
              </span>
            ) : undefined,
          ],
          [
            "Browser",
            e.userAgent ? (
              <span key="ua" className="break-all text-xs">
                {e.userAgent}
              </span>
            ) : undefined,
          ],
          [
            "Request ID",
            e.requestId ? (
              <span key="rid" className="font-mono text-xs">
                {e.requestId}
              </span>
            ) : undefined,
          ],
          ...Object.entries(e.meta ?? {}).map(([k, v]) => [k, v] as [string, React.ReactNode]),
        ] as [string, React.ReactNode][]
      ).filter(([, v]) => v !== undefined && v !== "")
    : [];
  return (
    <Modal
      open={!!e}
      onClose={onClose}
      wide
      title={e ? (e.kind === "request" ? `${e.method} ${e.path}` : verb(e.action)) : ""}
      sub={e ? `${KIND_LABEL[e.kind]} · ${e.service}` : undefined}
      footer={
        e?.requestId ? (
          <Button variant="secondary" icon={Globe} onClick={() => onRequest(e.requestId!)}>
            Everything from this request
          </Button>
        ) : undefined
      }
    >
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[9rem_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted sm:pt-0.5">{k}</dt>
            <dd className="min-w-0 break-words text-sm">{v}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
