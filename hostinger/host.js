/* Connects the P2P Admin page to this server. It offers the same data calls the page used inside Claude. */
(() => {
  const P = window.P2P, store = new Map(), subs = new Set();
  let since = 0, scope = "", ready = false, gone = false, running = null, again = false, timer = 0;
  const comments = { id: null, json: "" };
  const err = (code, message) => Object.assign(new Error(message || code), { code });
  const bucket = c => store.get(c) || store.set(c, new Map()).get(c);

  async function call(a, body, form) {
    let r;
    try { r = await fetch("api.php?a=" + a, { method: "POST", credentials: "same-origin", headers: form ? { "X-CSRF": P.csrf } : { "X-CSRF": P.csrf, "Content-Type": "application/json" }, body: form || JSON.stringify(body || {}) }); }
    catch { throw err("unavailable"); }
    const j = await r.json().catch(() => null);
    if (r.status === 401 || r.status === 403) { if (!gone) { gone = true; location.reload(); } throw err("revoked", j?.error); }
    if (!r.ok || !j) throw err(j?.code || "unavailable", j?.error);
    return j;
  }
  const snap = (id, x) => ({ id, exists: !!x, data: () => x?.d, metadata: { fromCache: false, hasPendingWrites: false } });
  function emit(s) {
    if (s.doc) return s.next(snap(s.id, bucket(s.coll).get(s.id)));
    let docs = [...bucket(s.coll)].map(([id, x]) => snap(id, x));
    docs.sort((a, b) => s.order ? (a.data()[s.order] > b.data()[s.order] ? 1 : a.data()[s.order] < b.data()[s.order] ? -1 : 0) : a.id < b.id ? -1 : 1);
    s.next({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false } });
  }
  const emitColl = cs => { for (const s of [...subs]) if (cs.has(s.coll)) emit(s); };
  /* Newer revisions win, so a slow reply never puts old data back. */
  function apply(c, id, rev, d) {
    const b = bucket(c), o = b.get(id);
    if (o && o.rev > rev) return false;
    if (d === null) return b.delete(id);
    if (o && o.rev === rev) return false;
    b.set(id, { rev, d }); return true;
  }
  async function pull() {
    const cid = comments.id;
    const j = await call("sync", { since, scope, comments: cid || undefined });
    const ch = new Set();
    if (j.full) {
      const keep = new Set(j.docs.map(x => x[0] + "/" + x[1]));
      for (const [c, b] of store) if (!c.includes("/")) for (const [id, x] of b) if (x.rev <= j.rev && !keep.has(c + "/" + id)) { b.delete(id); ch.add(c); }
    }
    for (const [c, id, rev, d] of j.docs) if (apply(c, id, rev, d)) ch.add(c);
    since = j.rev; scope = j.scope;
    if (cid && cid === comments.id && j.comments) {
      const c = "requests/" + cid + "/comments", b = bucket(c); let diff = b.size !== j.comments.length;
      const ids = new Set(j.comments.map(x => x[0]));
      for (const [id, x] of b) if (!ids.has(id) && x.rev <= j.rev) { b.delete(id); diff = true; }
      for (const [id, rev, d] of j.comments) if (apply(c, id, rev, d)) diff = true;
      if (diff || comments.first) { comments.first = false; ch.add(c); }
    }
    if (!ready) { ready = true; for (const s of [...subs]) emit(s); } else emitColl(ch);
  }
  function sync() {
    if (running) { again = true; return running; }
    clearTimeout(timer);
    running = pull().catch(() => {}).finally(() => { running = null; if (gone) return; if (again) { again = false; sync(); } else timer = setTimeout(sync, document.hidden ? 60000 : 5000); });
    return running;
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
  addEventListener("online", sync);

  const local = r => { if (r.d === null) { bucket(r.c).delete(r.id); emitColl(new Set([r.c])); } else if (apply(r.c, r.id, r.rev, r.d)) emitColl(new Set([r.c])); return r; };
  function listen(s) { subs.add(s); if (ready && !s.coll.includes("/")) queueMicrotask(() => subs.has(s) && emit(s)); return () => subs.delete(s); }
  function doc(path) {
    const i = path.lastIndexOf("/"), coll = path.slice(0, i), id = path.slice(i + 1);
    return {
      id, path,
      get: async () => { if (!ready) await sync(); return snap(id, bucket(coll).get(id)); },
      set: async data => { local(await call("set", { path, data })); },
      update: async data => { const base = coll === "items" && data.qty != null ? { qty: bucket(coll).get(id)?.d.qty ?? 0 } : undefined; local(await call("update", { path, data, base })); },
      delete: async () => { local(await call("delete", { path })); },
      onSnapshot: next => listen({ doc: 1, coll, id, next }),
    };
  }
  function collection(coll, order) {
    return {
      path: coll, doc: id => doc(coll + "/" + id), orderBy: f => collection(coll, f),
      onSnapshot: next => {
        const off = listen({ coll, order, next }), m = coll.match(/^requests\/(.+)\/comments$/);
        if (m) { comments.id = m[1]; comments.first = true; sync(); }
        return () => { off(); if (m && comments.id === m[1]) comments.id = null; };
      },
    };
  }
  const db = {
    doc, collection,
    nextTid: async () => (await call("nexttid")).tid,
    saveUser: async v => local(await call("user_save", v)),
    removeUser: async id => local(await call("user_remove", { id })),
    verifyUser: async id => local(await call("user_verify", { id })),
    mailbox: v => call("mailbox", v),
    verifySet: on => call("verify_set", { on }),
    avatar: async f => { const d = new FormData(); if (f) d.append("file", f, "photo.jpg"); return local(await call("avatar", null, d)); },
    account: v => call("account", v),
    backup: () => call("backup"),
    logout: async () => { gone = true; try { await call("logout"); } finally { location.href = "login.php"; } },
  };
  const user = { id: async () => P.id, isOwner: async () => P.owner, canEdit: async () => true, profiles: async () => call("names") };
  const downloads = { save: async ({ filename, data }) => {
    const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: "application/octet-stream" })), a = document.createElement("a");
    a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  } };
  const assets = { upload: f => { const d = new FormData(); d.append("file", f, f.name || "scan"); return call("upload", null, d); } };
  const caps = { db, user, downloads, assets };
  window.claude = { use: async n => caps[n] || null };
  sync();
})();
