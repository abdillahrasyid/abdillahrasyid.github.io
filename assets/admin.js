/* Admin: edits assets/data.js and uploads photos by committing to the GitHub repo through the GitHub API.
   Needs a fine-grained personal access token (Contents: read and write) that only lives in this browser. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var cfg = { owner: "abdillahrasyid", repo: "abdillahrasyid.github.io", branch: "main" };
  try { Object.assign(cfg, JSON.parse(LS.get("adm-cfg") || "{}")); } catch (e) {}
  var token = LS.get("adm-token") || "";
  var D = null, base = "", pending = {}, dirty = false, section = "site", openCards = {}, busy = false, pageNo = {}, PER = 10;
  var app = $("#app");

  /* ---------------- GitHub API ---------------- */
  function api(path, opts) {
    opts = opts || {};
    return fetch("https://api.github.com" + path, {
      method: opts.method || "GET",
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token, "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { var m = t; try { m = JSON.parse(t).message || t; } catch (e) {} var err = new Error(r.status + " " + m); err.status = r.status; throw err; });
      return r.status === 204 ? null : r.json();
    });
  }
  var rp = function (p) { return "/repos/" + cfg.owner + "/" + cfg.repo + p; };
  function b64decode(b) {
    var bin = atob(b.replace(/\n/g, "")), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function b64encodeBytes(buf) {
    var bytes = new Uint8Array(buf), s = "", CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }
  function b64encodeText(t) { return b64encodeBytes(new TextEncoder().encode(t)); }

  /* ---------------- data.js <-> object ---------------- */
  var COMMENTS = {
    SITE: "Profile, links and Scholar metrics", RESEARCH: "Research projects", IP: "Intellectual property",
    PUBLICATIONS: "Publications. type: journal | conference | service. authors: * marks corresponding author",
    SELECTED: "Home page: right-hand thumbnails", SOCIAL: "Home page: Social list", NAV: "Menu items", FREELANCE: "Projects (page: Project)", COURSES: "Courses (page: Lecturers)",
    STUDENTS: "Students. status: active | alumni", GALLERY: "Beyond Work gallery", PAGE_IMG: "Cover image of each section page", COVER: "Cover mode: image | spiral (animated ring text), with per-page overrides",
    UPDATES: "Updates. date: YYYY-MM-DD", TEXT: "Editable texts", THEME: "Page layout: default | alt"
  };
  function parseData(src) { var w = {}; new Function("window", src)(w); return w; }
  function serialize(obj) {
    var out = ["/* Site content. Edited by admin.html (or by hand). Each block is one JSON value. */"];
    Object.keys(obj).forEach(function (k) { out.push((COMMENTS[k] ? "/* " + COMMENTS[k] + " */\n" : "") + "window." + k + " = " + JSON.stringify(obj[k], null, 2) + ";\n"); });
    return out.join("\n") + "\n";
  }

  /* ---------------- schema ---------------- */
  var f = function (k, l, o) { return Object.assign({ k: k, l: l, t: "text" }, o || {}); };
  var STATUS = [["", "—"], ["Ongoing", "Ongoing"], ["Done", "Done"]];
  var PAGES = [["research", "Research"], ["publications", "Publication"], ["freelance", "Project"], ["ip", "IP Rights"], ["lecturers", "Lecturers"], ["students", "Students"], ["beyond", "Beyond Work"], ["updates", "Updates"]];
  var STUDENT_FIELDS = [
    f("status", "Status", { t: "sel", opts: [["active", "Active Student"], ["alumni", "Alumni"]] }), f("batch", "Angkatan", { t: "num" }), f("name", "Nama"), f("email", "Email"),
    f("topic", "Topik TA", { t: "area", wide: 1 }), f("photo", "Foto (persegi)", { t: "img", dir: "assets/img/students", max: 600, crop: "square", wide: 1 })];
  var SECTIONS = [
    { sep: "Umum" },
    { id: "theme", label: "Tampilan", type: "obj", title: "Gaya tampilan situs", hint: "Default: foto di kanan. Alternatif: foto di kiri sebagai kartu, menu dan teks di kanan. Berlaku untuk Home dan semua halaman. Untuk mencoba tanpa mengubah situs, tambahkan ?layout=alt di akhir alamat halaman.", fields: [
      f("THEME.layout", "Gaya tampilan", { t: "sel", opts: [["default", "Default"], ["alt", "Alternatif"]], wide: 1 })
    ] },
    { id: "site", label: "Profil", type: "obj", title: "Profil", hint: "Nama, afiliasi, tautan, dan angka Google Scholar yang tampil di situs.", fields: [
      f("SITE.name", "Nama"), f("SITE.degrees", "Gelar"), f("SITE.role", "Jabatan"), f("SITE.affiliation", "Afiliasi"), f("SITE.location", "Lokasi"), f("SITE.email", "Email"),
      f("SITE.photo", "Foto profil (persegi)", { t: "img", dir: "assets/img", max: 900, crop: "square", wide: 1 }),
      f("SITE.interests", "Minat riset (satu per baris)", { t: "lines", wide: 1 }),
      { h: "Tautan (dipakai untuk tautan otomatis di paragraf Home; daftar Social diatur di menu Social)" },
      f("SITE.links.scholar", "Google Scholar"), f("SITE.links.linkedin", "LinkedIn"), f("SITE.links.staff", "Halaman staf"), f("SITE.links.orcid", "ORCID"), f("SITE.links.scopus", "Scopus"), f("SITE.links.sinta", "SINTA"),
      { h: "Metrik Scholar" },
      f("SITE.metrics.citations", "Sitasi", { t: "num" }), f("SITE.metrics.hindex", "h-index", { t: "num" }), f("SITE.metrics.i10", "i10-index", { t: "num" }),
      f("SITE.citationsByYear", "Sitasi per tahun (format: 2025: 6, satu per baris)", { t: "kv", wide: 1 })
    ] },
    { id: "social", label: "Social", type: "list", key: "SOCIAL", title: "Daftar Social di Home", hint: "Tautan yang tampil di bagian Social pojok bawah halaman Home. Urutan di sini adalah urutan di situs (maksimal 8). Tautan yang kosong tidak ditampilkan.", blank: { label: "", url: "" },
      itemTitle: function (i) { return i.label || "(tanpa nama)"; }, itemSub: function (i) { return i.url; }, fields: [f("label", "Nama tampilan (mis. LinkedIn)"), f("url", "Tautan lengkap (https://…)", { wide: 1 })] },
    { id: "home", label: "Teks Home", type: "obj", title: "Teks halaman Home", hint: "Judul besar, perkenalan, dan paragraf About. Kata “publications”, “Google Scholar”, dan “LinkedIn” di paragraf terakhir otomatis menjadi tautan.", fields: [
      f("TEXT.home.heading", "Judul besar", { t: "area", wide: 1 }), f("TEXT.home.intro", "Perkenalan singkat", { t: "area", wide: 1 }),
      f("TEXT.home.lead", "About: paragraf tebal (nama)", { t: "area", wide: 1 }), f("TEXT.home.body", "About: paragraf isi", { t: "area", wide: 1 }), f("TEXT.home.tail", "About: paragraf penutup", { t: "area", wide: 1 })
    ] },
    { id: "pages", label: "Teks Halaman", type: "obj", title: "Judul dan keterangan tiap halaman", hint: "Judul besar dan kalimat pengantar di bawahnya.", fields: (function () {
      var a = []; PAGES.forEach(function (p) { a.push({ h: p[1] }); a.push(f("TEXT.pages." + p[0] + ".title", "Judul")); a.push(f("TEXT.pages." + p[0] + ".note", "Keterangan", { t: "area" })); }); return a; })() },
    { id: "menu", label: "Menu", type: "list", key: "NAV", title: "Menu navigasi", hint: "Urutan di sini adalah urutan di situs. Jangan ubah “Tautan” kecuali Anda tahu nama filenya.", blank: { label: "", href: "" },
      itemTitle: function (i) { return i.label || "(kosong)"; }, itemSub: function (i) { return i.href; }, fields: [f("label", "Nama menu"), f("href", "Tautan (file)")] },
    { sep: "Gambar" },
    { id: "selected", label: "Foto Home", type: "list", key: "SELECTED", title: "Foto di panel kanan halaman Home", hint: "Empat foto bernomor di bawah. Tiap foto membuka tautan saat diklik.", blank: { name: "", year: new Date().getFullYear(), venue: "", url: "", image: "", a: "#5d7f66", b: "#1d3b2c" },
      itemTitle: function (i) { return i.name || "(tanpa nama)"; }, itemSub: function (i) { return i.year; }, fields: [
        f("name", "Judul pendek"), f("year", "Tahun", { t: "num" }), f("venue", "Jurnal / acara"), f("url", "Tautan saat diklik"),
        f("image", "Foto", { t: "img", dir: "assets/img", max: 1600, wide: 1 }), f("a", "Warna cadangan 1"), f("b", "Warna cadangan 2")] },
    { id: "cover", label: "Cover Halaman", type: "obj", title: "Cover halaman", hint: "Panel di sisi kanan halaman Research, Publication, Project, IP Rights, Lecturers, dan Updates. Pilih satu mode untuk semua halaman, lalu timpa per halaman bila perlu. Mode Foto butuh gambar; mode Animasi memakai teks melingkar yang bisa Anda ubah.", fields: (function () {
      var MODES = [["image", "Foto"], ["spiral", "Animasi teks melingkar"]], OV = [["", "Ikuti pengaturan umum"]].concat(MODES);
      var eff = function (pg) { return getPath("COVER.pages." + pg + ".mode") || getPath("COVER.mode") || "image"; };
      var CP = PAGES.filter(function (p) { return p[0] !== "students" && p[0] !== "beyond"; });
      var anySpiral = function () { return CP.some(function (p) { return eff(p[0]) === "spiral"; }); };
      var a = [{ h: "Umum" }, f("COVER.mode", "Mode untuk semua halaman", { t: "sel", opts: MODES, re: 1 }),
        f("COVER.text", "Teks animasi umum (huruf kapital otomatis, titik di akhir jadi bulatan)", { wide: 1, show: anySpiral }),
        f("COVER.bg", "Warna latar animasi (mis. #232323)", { show: anySpiral }), f("COVER.fg", "Warna huruf animasi (bawaan #8a8a8a)", { show: anySpiral })];
      CP.forEach(function (p) {
        var pg = p[0];
        a.push({ h: p[1] });
        a.push(f("COVER.pages." + pg + ".mode", "Mode", { t: "sel", opts: OV, re: 1, wide: 1 }));
        a.push(f("PAGE_IMG." + pg, "Foto cover", { t: "img", dir: "assets/img", max: 1600, wide: 1, show: function () { return eff(pg) === "image"; } }));
        a.push(f("COVER.pages." + pg + ".caption", "Caption foto (teks kecil di bawah gambar, opsional)", { opt: 1, wide: 1, show: function () { return eff(pg) === "image"; } }));
        a.push(f("COVER.pages." + pg + ".text", "Teks khusus halaman ini (kosongkan untuk memakai teks umum)", { opt: 1, wide: 1, show: function () { return eff(pg) === "spiral"; } }));
      });
      return a; })() },
    { sep: "Konten" },
    { id: "updates", label: "Updates", type: "list", key: "UPDATES", sort: "date", title: "Updates", hint: "Kegiatan yang sedang atau baru dikerjakan. Daftar tampil dari yang terbaru.", blank: { date: new Date().toISOString().slice(0, 10), category: "Research", status: "Ongoing", photo: "", title: "", text: "", link: "" },
      itemTitle: function (i) { return i.title || "(tanpa judul)"; }, itemSub: function (i) { return i.date; }, fields: [
        f("date", "Tanggal", { t: "date" }), f("category", "Kategori"), f("status", "Status", { t: "sel", opts: STATUS }), f("link", "Tautan (opsional)", { opt: 1 }),
        f("title", "Judul", { wide: 1 }), f("text", "Ringkasan", { t: "area", wide: 1 }), f("photo", "Foto (4:3)", { t: "img", dir: "assets/img/updates", max: 1200, wide: 1 })] },
    { id: "research", label: "Research", type: "list", key: "RESEARCH", title: "Proyek riset", blank: { year: new Date().getFullYear(), title: "", funding: "" },
      itemTitle: function (i) { return i.title || "(tanpa judul)"; }, itemSub: function (i) { return i.year; }, fields: [f("year", "Tahun", { t: "num" }), f("title", "Judul", { t: "area", wide: 1 }), f("funding", "Sumber pendanaan / hibah", { opt: 1, wide: 1 })] },
    { id: "publications", label: "Publication", type: "list", key: "PUBLICATIONS", sort: "year", title: "Publikasi", hint: "Tandai corresponding author dengan * di belakang namanya.", blank: { type: "journal", year: new Date().getFullYear(), authors: ["R Abdillah*"], title: "", venue: "" },
      itemTitle: function (i) { return i.title || "(tanpa judul)"; }, itemSub: function (i) { return i.year + " · " + i.type; }, fields: [
        f("type", "Jenis", { t: "sel", opts: [["journal", "Journal article"], ["conference", "Conference paper"], ["service", "Community service"]] }), f("year", "Tahun", { t: "num" }),
        f("title", "Judul", { t: "area", wide: 1 }), f("authors", "Penulis (satu per baris)", { t: "lines", wide: 1 }), f("venue", "Jurnal / konferensi, volume, halaman", { wide: 1 }), f("cites", "Jumlah sitasi (opsional)", { t: "num", opt: 1 })] },
    { id: "freelance", label: "Project", type: "list", key: "FREELANCE", addTop: 1, title: "Project", hint: "Urutan di sini adalah urutan di halaman Project. Atur lewat tombol Atas, ↑, dan ↓ di sebelah kanan judul tiap project (tanpa perlu membuka kartunya). Project baru masuk di paling atas. Tiap project bisa diberi gambar thumbnail (rasio 4:3 paling pas) dan halaman detail. Halaman detail dibuat dari blok judul, teks, gambar, dan video; urutannya bisa digeser. Project yang punya halaman detail akan membukanya saat judul diklik.", blank: { year: new Date().getFullYear(), title: "", client: "", kind: "Website", sub: "", url: "", thumb: "", blocks: [] },
      itemTitle: function (i) { return i.title || "(tanpa judul)"; }, itemSub: function (i) { return i.year; }, fields: [
        f("year", "Tahun", { t: "num" }), f("kind", "Jenis"), f("title", "Judul", { wide: 1 }), f("sub", "Sub judul (satu kalimat singkat, opsional)", { opt: 1, wide: 1 }), f("client", "Klien / mitra"), f("url", "Tautan (opsional)", { opt: 1 }),
        f("thumb", "Gambar thumbnail (4:3, opsional)", { t: "img", dir: "assets/img/projects", max: 900, wide: 1, opt: 1 }),
        f("slug", "Alamat halaman detail (opsional, mis. timelab-photobooth-ai; kosong = dari judul)", { opt: 1, wide: 1 }),
        f("blocks", "Halaman detail project (seperti blog). Kosongkan jika tidak perlu: judul akan langsung membuka tautan di atas.", { t: "blocks", wide: 1 })] },
    { id: "ip", label: "IP Rights", type: "list", key: "IP", sort: "year", title: "Hak kekayaan intelektual", blank: { year: new Date().getFullYear(), title: "", kind: "" },
      itemTitle: function (i) { return i.title || "(tanpa judul)"; }, itemSub: function (i) { return i.year; }, fields: [
        f("year", "Tahun", { t: "num" }), f("kind", "Jenis (mis. Hak Cipta Nasional)"), f("title", "Judul", { wide: 1 })] },
    { id: "courses", label: "Lecturers", type: "list", key: "COURSES", title: "Mata kuliah", hint: "Urutan di sini adalah urutan di halaman Lecturers. Gunakan ↑ Naik / ↓ Turun pada tiap mata kuliah untuk mengubah urutan; mata kuliah baru masuk di paling bawah.", blank: { code: "", title: "", level: "", term: "" },
      itemTitle: function (i) { return i.title || "(tanpa judul)"; }, itemSub: function (i) { return i.code; }, fields: [
        f("code", "Kode"), f("level", "Jenjang"), f("term", "Semester / tahun"), f("title", "Nama mata kuliah", { wide: 1 })] },
    { id: "students", label: "Students", type: "list", key: "STUDENTS", where: { status: "active" }, tabs: [["students", "Mahasiswa"], ["alumni", "Alumni"]], title: "Students", hint: "Untuk memindahkan ke Alumni, ubah Status menjadi Alumni.", blank: { status: "active", name: "", photo: "", batch: new Date().getFullYear(), topic: "", email: "" },
      itemTitle: function (i) { return i.name || "(tanpa nama)"; }, itemSub: function (i) { return "Angkatan " + i.batch; }, fields: STUDENT_FIELDS },
    { id: "alumni", label: "Alumni", type: "list", key: "STUDENTS", where: { status: "alumni" }, nav: false, tabs: [["students", "Mahasiswa"], ["alumni", "Alumni"]], title: "Students", hint: "Untuk memindahkan ke Students, ubah Status menjadi Active Student.", blank: { status: "alumni", name: "", photo: "", batch: new Date().getFullYear(), topic: "", email: "" },
      itemTitle: function (i) { return i.name || "(tanpa nama)"; }, itemSub: function (i) { return "Angkatan " + i.batch; }, fields: STUDENT_FIELDS },
    { id: "gallery", label: "Beyond Work", type: "list", key: "GALLERY", title: "Galeri Beyond Work", hint: "Urutan di sini adalah urutan di halaman. Foto 4:5 (potret) paling pas. Ukuran foto dikecilkan otomatis saat diunggah.", blank: { src: "", caption: "", year: new Date().getFullYear() },
      itemTitle: function (i) { return i.caption || "(tanpa caption)"; }, itemSub: function (i) { return i.year; }, fields: [
        f("caption", "Caption singkat"), f("year", "Tahun", { t: "num" }), f("src", "Foto", { t: "img", dir: "assets/img/gallery", max: 1600, wide: 1 })] }
  ];
  var byId = function (id) { return SECTIONS.filter(function (s) { return s.id === id; })[0]; };

  /* ---------------- path helpers ---------------- */
  function getPath(p) { var o = D, a = p.split("."); for (var i = 0; i < a.length; i++) { if (o == null) return undefined; o = o[a[i]]; } return o; }
  function setPath(p, v) {
    var a = p.split("."), o = D;
    for (var i = 0; i < a.length - 1; i++) { if (o[a[i]] == null) o[a[i]] = /^\d+$/.test(a[i + 1]) ? [] : {}; o = o[a[i]]; }
    if (v === undefined) delete o[a[a.length - 1]]; else o[a[a.length - 1]] = v;
  }
  function kvToText(o) { return Object.keys(o || {}).map(function (k) { return k + ": " + o[k]; }).join("\n"); }
  function textToKv(t) { var o = {}; t.split("\n").forEach(function (l) { var m = l.match(/^\s*([^:]+?)\s*:\s*(-?\d+(?:\.\d+)?)\s*$/); if (m) o[m[1]] = Number(m[2]); }); return o; }

  /* ---------------- field rendering ---------------- */
  function fieldHTML(fd, path) {
    if (fd.h) return "<h3 class='gh'>" + esc(fd.h) + "</h3>";
    if (fd.show && !fd.show()) return "";
    if (fd.t === "blocks") return blocksHTML(fd, path);
    var v = getPath(path), w = fd.wide ? " wide" : "", ph = "data-path='" + esc(path) + "' data-ft='" + fd.t + "'" + (fd.opt ? " data-opt='1'" : "") + (fd.re ? " data-re='1'" : "");
    var lab = "<label>" + esc(fd.l) + "</label>", c;
    if (fd.t === "area") c = "<textarea " + ph + ">" + esc(v) + "</textarea>";
    else if (fd.t === "lines") c = "<textarea " + ph + ">" + esc((v || []).join("\n")) + "</textarea>";
    else if (fd.t === "kv") c = "<textarea " + ph + ">" + esc(kvToText(v)) + "</textarea>";
    else if (fd.t === "num") c = "<input type='number' step='any' " + ph + " value='" + esc(v) + "'>";
    else if (fd.t === "date") c = "<input type='date' " + ph + " value='" + esc(v) + "'>";
    else if (fd.t === "sel") c = "<select " + ph + ">" + fd.opts.map(function (o) { return "<option value='" + esc(o[0]) + "'" + (String(v == null ? "" : v) === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>";
    else if (fd.t === "img") {
      var src = v ? (pending[v] ? pending[v].preview : v) : "";
      c = "<div class='imgf'>" + (src ? "<img class='pv' src='" + esc(src) + "' alt=''>" : "<span class='pv'></span>") + "<div class='col'><input type='text' " + ph.replace("data-ft='img'", "data-ft='text'") + " value='" + esc(v) + "' placeholder='assets/img/…'>" +
        "<span><label class='btn small' style='cursor:pointer'>Unggah foto<input type='file' accept='image/*' data-up='" + esc(path) + "' data-dir='" + esc(fd.dir) + "' data-max='" + (fd.max || 1600) + "' data-crop='" + (fd.crop || "") + "'></label></span><span class='note' data-note></span></div></div>";
    } else c = "<input type='text' " + ph + " value='" + esc(v) + "'>";
    return "<div class='fld" + w + "'>" + lab + c + "</div>";
  }
  /* ---- page builder: a list of blocks (heading / text / image / video) ---- */
  var BLOCK_NAMES = { heading: "Judul bagian", text: "Teks", image: "Gambar", video: "Video", gallery: "Galeri foto" };
    var RTE_BTNS = [["p", "P", "Paragraf biasa"], ["h2", "H2", "Judul besar"], ["h3", "H3", "Judul kecil"], "|",
      ["bold", "<b>B</b>", "Tebal (Cmd/Ctrl+B)"], ["italic", "<i>I</i>", "Miring (Cmd/Ctrl+I)"], ["underline", "<u>U</u>", "Garis bawah (Cmd/Ctrl+U)"], ["strike", "<s>S</s>", "Coret"], "|",
      ["ul", "• Daftar", "Daftar berpoin"], ["ol", "1. Daftar", "Daftar bernomor"], ["quote", "❝ Kutipan", "Kutipan"], ["hr", "―", "Garis pemisah"], "|",
      ["image", "🖼 Gambar / GIF", "Sisipkan gambar atau GIF di posisi kursor"], ["video", "▶ Video", "Sisipkan video (YouTube, Vimeo, atau file .mp4) di posisi kursor"], "|",
      ["left", "⇤", "Rata kiri"], ["center", "↔", "Rata tengah"], ["right", "⇥", "Rata kanan"], "|",
      ["link", "Tautan", "Beri tautan pada teks yang dipilih"], ["unlink", "Lepas", "Hapus tautan"], ["clear", "Bersihkan", "Hapus semua format pada teks yang dipilih"]];
    var rteBar = RTE_BTNS.map(function (b) { return b === "|" ? "<span class='sp'></span>" : "<button type='button' class='rtb' data-cmd='" + b[0] + "' title='" + esc(b[2]) + "'>" + b[1] + "</button>"; }).join("");
  var SIZES = [["", "Selebar kolom teks (100%)"], ["l", "Besar (± tiga perempat)"], ["m", "Sedang (± setengah)"], ["s", "Kecil (± sepertiga)"], ["full", "Selebar halaman"]];
  var ALIGNS = [["", "Rata kiri"], ["center", "Tengah"], ["right", "Rata kanan"]];
  var newBlock = function (t) {
    return t === "gallery" ? { type: "gallery", cols: "3", layout: "", width: "", items: [] } : t === "text" ? { type: "text", html: "" } : t === "image" ? { type: "image", src: "", caption: "" } : t === "video" ? { type: "video", url: "", poster: "", caption: "" } : { type: t, text: "" };
  };
  function blocksHTML(fd, path) {
    var arr = getPath(path) || [], n = arr.length;
    var h = "<div class='fld wide blocks' data-bpath='" + esc(path) + "'><label>" + esc(fd.l) + "</label>";
    h += arr.map(function (b, j) {
      var p = path + "." + j, body = "";
      if (b.type === "heading") body = fieldHTML(f("text", "Judul bagian", { wide: 1 }), p + ".text");
      else if (b.type === "text") {
        var raw = b.html != null ? b.html : (b.text ? RT.fromPlain(b.text) : "");
        body = "<div class='fld wide'><label>Teks. Gambar, GIF, dan video bisa disisipkan di sela teks lewat tombol di atas editor (klik gambar/video untuk memilihnya, lalu tekan Backspace/Delete; atau pakai tombol di atasnya).</label><div class='rte' data-rte='" + esc(p) + "'><div class='rtbar'>" + rteBar + "</div><div class='rte-ed' contenteditable='true' spellcheck='true'>" + RT.clean(raw) + "</div></div></div>";
      }
      else if (b.type === "image") body = fieldHTML(f("src", "Gambar (foto dikecilkan otomatis; GIF animasi dipertahankan, maks 8 MB)", { t: "img", dir: "assets/img/projects", max: 1600, wide: 1 }), p + ".src") + fieldHTML(f("caption", "Caption (opsional)", { opt: 1, wide: 1 }), p + ".caption") + fieldHTML(f("size", "Ukuran", { t: "sel", opts: SIZES, opt: 1 }), p + ".size") + fieldHTML(f("align", "Perataan (untuk ukuran kecil/sedang/besar)", { t: "sel", opts: ALIGNS, opt: 1 }), p + ".align");
      else if (b.type === "video") body = fieldHTML(f("url", "Tautan video: YouTube / Vimeo, atau file .mp4", { wide: 1 }), p + ".url") +
        "<div class='fld wide'><label>Atau unggah file video (.mp4, maks 15 MB)</label><div><label class='btn small' style='cursor:pointer'>Pilih video<input type='file' accept='video/mp4,video/webm' data-upv='" + esc(p + ".url") + "' style='display:none'></label> <span class='note' data-note></span></div></div>" +
        fieldHTML(f("poster", "Gambar sampul video (opsional; YouTube otomatis memakai sampul bawaannya)", { t: "img", dir: "assets/img/projects", max: 1600, wide: 1, opt: 1 }), p + ".poster") +
        fieldHTML(f("caption", "Caption (opsional)", { opt: 1, wide: 1 }), p + ".caption") + fieldHTML(f("size", "Ukuran", { t: "sel", opts: SIZES, opt: 1 }), p + ".size") + fieldHTML(f("align", "Perataan (untuk ukuran kecil/sedang/besar)", { t: "sel", opts: ALIGNS, opt: 1 }), p + ".align") +
        fieldHTML(f("mode", "Cara putar", { t: "sel", opts: [["", "Dengan tombol play"], ["loop", "Seperti GIF: otomatis, tanpa suara, berulang (file .mp4 saja)"]], opt: 1 }), p + ".mode") +
        "<p class='note fld wide'>Saran agar situs tetap ringan: unggah video ke YouTube (pilih Unlisted) lalu tempel tautannya di sini. Video baru dimuat saat pengunjung menekan tombol play. Pakai file .mp4 hanya untuk klip pendek.</p>";
      if (b.type === "gallery") body = galleryHTML(b, p);
      return "<div class='blk' data-bj='" + j + "'><div class='bh'><span class='mono'>" + (j + 1) + ". " + esc(BLOCK_NAMES[b.type] || b.type) + "</span><span class='bact'>" +
        "<button class='btn small' data-bact='up'" + (j === 0 ? " disabled" : "") + ">↑</button><button class='btn small' data-bact='down'" + (j === n - 1 ? " disabled" : "") + ">↓</button><button class='btn small danger' data-bact='del'>Hapus</button></span></div><div class='grid2'>" + body + "</div></div>";
    }).join("");
    h += "<div class='badd'><span class='muted mono'>Tambah:</span> <button class='btn small' data-bact='add-heading'>+ Judul</button><button class='btn small' data-bact='add-text'>+ Teks</button><button class='btn small' data-bact='add-image'>+ Gambar</button><button class='btn small' data-bact='add-video'>+ Video</button><button class='btn small' data-bact='add-gallery'>+ Galeri foto</button></div></div>";
    return h;
  }
  /* gallery block: a grid of photos (upload several at once) */
  function galleryHTML(b, p) {
    var items = b.items || [];
    var sel = function (k, label, opts) { return fieldHTML(f(k, label, { t: "sel", opts: opts, opt: 1 }), p + "." + k); };
    var h = sel("cols", "Jumlah kolom", [["3", "3 kolom"], ["2", "2 kolom"], ["4", "4 kolom"]]) +
      sel("layout", "Bentuk foto", [["", "Kotak seragam 4:3 (dipotong rapi)"], ["square", "Persegi 1:1 (dipotong)"], ["natural", "Rasio asli (susunan bata)"]]) +
      sel("width", "Lebar galeri", [["", "Selebar halaman"], ["col", "Selebar kolom teks"]]);
    h += "<div class='fld wide gedit' data-gpath='" + esc(p + ".items") + "'><label>Foto (" + items.length + ")</label><div class='gitems'>" + items.map(function (it, k) {
      var src = it.src ? (pending[it.src] ? pending[it.src].preview : it.src) : "";
      return "<div class='gitem' data-gi='" + k + "'>" + (src ? "<img src='" + esc(src) + "' alt=''>" : "<span class='noimg'></span>") +
        "<input type='text' data-path='" + esc(p + ".items." + k + ".caption") + "' data-ft='text' data-opt='1' value='" + esc(it.caption || "") + "' placeholder='Caption (opsional)'>" +
        "<span class='gact'><button type='button' class='btn small' data-gact='up'" + (k === 0 ? " disabled" : "") + " title='Geser ke depan'>←</button><button type='button' class='btn small' data-gact='down'" + (k === items.length - 1 ? " disabled" : "") + " title='Geser ke belakang'>→</button><button type='button' class='btn small danger' data-gact='del'>Hapus</button></span></div>";
    }).join("") + "</div><div class='gadd'><label class='btn small' style='cursor:pointer'>+ Tambah foto (bisa pilih banyak sekaligus)<input type='file' accept='image/*' multiple data-gup='" + esc(p + ".items") + "' style='display:none'></label> <span class='note'>Foto dikecilkan otomatis (maks 1600 px). Klik foto di situs untuk memperbesar.</span></div></div>";
    return h;
  }
  function rerenderKeep() {
    var s = byId(section);
    document.querySelectorAll(".card").forEach(function (c) { openCards[s.id + c.dataset.i] = c.open; });
    var y = window.scrollY; markDirty(); renderSection(); window.scrollTo(0, y);
  }
  function galleryAction(b) {
    var box = b.closest(".gedit"), arr = getPath(box.dataset.gpath), j = +b.closest(".gitem").dataset.gi, act = b.dataset.gact;
    if (!Array.isArray(arr)) return;
    if (act === "del") { if (!confirmOnce(b)) return; arr.splice(j, 1); }
    else if ((act === "up" && j > 0) || (act === "down" && j < arr.length - 1)) { var k = act === "up" ? j - 1 : j + 1, t = arr[j]; arr[j] = arr[k]; arr[k] = t; }
    else return;
    rerenderKeep();
  }
  function doGalleryUpload(input) {
    var files = Array.prototype.slice.call(input.files), path = input.dataset.gup;
    input.value = ""; if (!files.length) return;
    var arr = getPath(path); if (!Array.isArray(arr)) { setPath(path, []); arr = getPath(path); }
    var ok = 0, fail = [];
    toast("Memproses " + files.length + " foto…");
    files.reduce(function (p, file) {
      return p.then(function () {
        return prepImage(file, 1600).then(function (r) { arr.push({ src: stageImage(file, "assets/img/projects", r), caption: "" }); ok++; })
          .catch(function (err) { fail.push(file.name + " (" + err.message + ")"); });
      });
    }, Promise.resolve()).then(function () {
      rerenderKeep();
      toast(ok + " foto ditambahkan. Tekan “Simpan & publikasikan”." + (fail.length ? " Gagal: " + fail.join("; ") : ""), !ok && fail.length > 0);
    });
  }
  function blockAction(b) {
    var path = b.closest(".blocks").dataset.bpath, act = b.dataset.bact, blk = b.closest(".blk"), j = blk ? +blk.dataset.bj : -1;
    var arr = getPath(path); if (!Array.isArray(arr)) { setPath(path, []); arr = getPath(path); }
    var s = byId(section);
    document.querySelectorAll(".card").forEach(function (c) { openCards[s.id + c.dataset.i] = c.open; });
    if (act.indexOf("add-") === 0) arr.push(newBlock(act.slice(4)));
    else if (act === "del") { if (!confirmOnce(b)) return; arr.splice(j, 1); }
    else if ((act === "up" && j > 0) || (act === "down" && j < arr.length - 1)) { var k = act === "up" ? j - 1 : j + 1, t = arr[j]; arr[j] = arr[k]; arr[k] = t; }
    else return;
    var y = window.scrollY; markDirty(); renderSection(); window.scrollTo(0, y);
  }
  var rteTarget = null;
  function rteFileInput() {
    var i = document.getElementById("rteFile");
    if (!i) { i = document.createElement("input"); i.type = "file"; i.id = "rteFile"; i.accept = "image/*"; i.style.display = "none"; i.addEventListener("change", onRteFile); document.body.appendChild(i); }
    return i;
  }
  function rememberRange(ed) {
    var sel = window.getSelection(), r = sel.rangeCount ? sel.getRangeAt(0) : null;
    if (!r || !ed.contains(r.commonAncestorContainer)) { r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); }
    return r.cloneRange();
  }
  function insertAtRange(ed, range, html) {
    ed.focus(); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    document.execCommand("insertHTML", false, html);
    decorateRTE(ed.closest(".rte")); syncRTE(ed);
  }
  function onRteFile(e) {
    var input = e.target, file = input.files[0], t = rteTarget; input.value = "";
    if (!file || !t) return;
    prepImage(file, 1600).then(function (r) {
      var np = stageImage(file, "assets/img/projects", r);
      insertAtRange(t.ed, t.range, "<figure contenteditable='false'><img src='" + pending[np].preview + "' data-src='" + esc(np) + "' alt=''><figcaption contenteditable='true'></figcaption></figure><p><br></p>");
      toast(sizeNote(r));
    }).catch(function (err) { toast("Gagal: " + err.message, true); });
  }
  // make figures / video placeholders atomic in the editor, show not-yet-uploaded images from memory
  function decorateRTE(root) {
    (root.classList && root.classList.contains("rte-ed") ? [root] : Array.prototype.slice.call(root.querySelectorAll(".rte-ed"))).forEach(function (ed) {
      Array.prototype.forEach.call(ed.querySelectorAll("figure"), function (f) {
        f.setAttribute("contenteditable", "false");
        var im = f.querySelector("img");
        if (im) { var src = im.getAttribute("src"); if (pending[src]) { im.setAttribute("data-src", src); im.setAttribute("src", pending[src].preview); } }
        if (!f.querySelector(".figbar")) {
          var bar = document.createElement("div"); bar.className = "figbar"; bar.setAttribute("contenteditable", "false");
          bar.innerHTML = "<span>Ukuran</span><button type='button' data-fsz='s'>Kecil</button><button type='button' data-fsz='m'>Sedang</button><button type='button' data-fsz='l'>Besar</button><button type='button' data-fsz='f'>100%</button><span class='sp'></span><span>Posisi</span><button type='button' data-fal='left'>Kiri</button><button type='button' data-fal='center'>Tengah</button><button type='button' data-fal='right'>Kanan</button><span class='sp'></span><button type='button' data-fmv='up' title='Pindah ke atas'>↑</button><button type='button' data-fmv='down' title='Pindah ke bawah'>↓</button><button type='button' data-fdel='1' class='del' title='Hapus'>Hapus</button>";
          f.insertBefore(bar, f.firstChild);
        }
        markFig(f);
        var fc = f.querySelector("figcaption"); if (!fc) { fc = document.createElement("figcaption"); f.appendChild(fc); }
        fc.setAttribute("contenteditable", "true");
      });
      Array.prototype.forEach.call(ed.querySelectorAll(".rt-video"), function (d) {
        d.setAttribute("contenteditable", "false");
        d.innerHTML = "<span class='vt'></span><span class='figbar vbar'><span class='sp'></span><button type='button' data-fmv='up' title='Pindah ke atas'>↑</button><button type='button' data-fmv='down' title='Pindah ke bawah'>↓</button><button type='button' data-fdel='1' class='del' title='Hapus'>Hapus</button></span>";
        d.querySelector(".vt").textContent = "▶ Video: " + d.getAttribute("data-url");
      });
    });
  }
  function markFig(f) {
    var cl = f.classList, sz = cl.contains("rt-s") ? "s" : cl.contains("rt-m") ? "m" : cl.contains("rt-l") ? "l" : "f", al = cl.contains("rt-center") ? "center" : cl.contains("rt-right") ? "right" : "left";
    Array.prototype.forEach.call(f.querySelectorAll("button[data-fsz]"), function (b) { b.setAttribute("aria-pressed", b.dataset.fsz === sz); });
    Array.prototype.forEach.call(f.querySelectorAll("button[data-fal]"), function (b) { b.setAttribute("aria-pressed", b.dataset.fal === al); });
  }
  function mediaAction(b) {
    var box = b.closest("figure, .rt-video"), ed = box && box.closest(".rte-ed"); if (!ed) return;
    if (b.dataset.fdel) { box.remove(); if (!ed.firstChild) ed.innerHTML = "<p><br></p>"; }
    else if (b.dataset.fmv === "up") { var pv = box.previousElementSibling; if (pv) ed.insertBefore(box, pv); }
    else if (b.dataset.fmv === "down") { var nx = box.nextElementSibling; if (nx) nx.after(box); }
    syncRTE(ed);
  }
  function figAction(b) {
    var f = b.closest("figure"), ed = f.closest(".rte-ed");
    if (b.dataset.fsz) { f.classList.remove("rt-s", "rt-m", "rt-l"); if (b.dataset.fsz !== "f") f.classList.add("rt-" + b.dataset.fsz); }
    if (b.dataset.fal) { f.classList.remove("rt-left", "rt-center", "rt-right"); if (b.dataset.fal !== "left") f.classList.add("rt-" + b.dataset.fal); }
    markFig(f); syncRTE(ed);
  }
  function syncRTE(ed) {
    var c = ed.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll(".figbar"), function (x) { x.remove(); });
    Array.prototype.forEach.call(c.querySelectorAll("img[data-src]"), function (i) { i.setAttribute("src", i.getAttribute("data-src")); });
    var box = ed.closest(".rte"), p = box.dataset.rte, html = RT.clean(c.innerHTML);
    setPath(p + ".html", html || ""); setPath(p + ".text", undefined);
    markDirty();
  }
  function rteCmd(btn) {
    var ed = btn.closest(".rte").querySelector(".rte-ed"), c = btn.dataset.cmd, ex = function (n, v) { document.execCommand(n, false, v == null ? null : v); };
    ed.focus();
    try { ex("defaultParagraphSeparator", "p"); } catch (e) {}
    var block = function (tag) {
      var sel = window.getSelection(), node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement), cur = node && node.closest ? node.closest("h2,h3,blockquote,p,li") : null;
      ex("formatBlock", cur && cur.tagName === tag.toUpperCase() ? "P" : tag);
    };
    if (c === "bold" || c === "italic" || c === "underline") ex(c);
    else if (c === "strike") ex("strikeThrough");
    else if (c === "p") ex("formatBlock", "P");
    else if (c === "h2" || c === "h3" || c === "quote") block(c === "quote" ? "blockquote" : c);
    else if (c === "ul") ex("insertUnorderedList");
    else if (c === "ol") ex("insertOrderedList");
    else if (c === "hr") ex("insertHorizontalRule");
    else if (c === "left") ex("justifyLeft");
    else if (c === "center") ex("justifyCenter");
    else if (c === "right") ex("justifyRight");
    else if (c === "unlink") ex("unlink");
    else if (c === "clear") { ex("removeFormat"); ex("unlink"); ex("formatBlock", "P"); }
    else if (c === "image") { rteTarget = { ed: ed, range: rememberRange(ed) }; rteFileInput().click(); return; }
    else if (c === "video") {
      var range = rememberRange(ed), vurl = prompt("Tempel tautan video (YouTube / Vimeo / file .mp4)", "https://");
      if (!vurl || vurl === "https://") return;
      vurl = vurl.trim(); if (!/^(https:\/\/|assets\/)/i.test(vurl)) { toast("Tautan video harus diawali https://", true); return; }
      insertAtRange(ed, range, "<div class='rt-video' data-url='" + esc(vurl) + "' contenteditable='false'>▶ Video: " + esc(vurl) + "</div><p><br></p>");
      return;
    }
    else if (c === "link") {
      var url = prompt("Alamat tautan (https://…)", "https://");
      if (!url || url === "https://") return;
      if (!/^(https?:|mailto:|tel:)/i.test(url)) url = "https://" + url;
      ex("createLink", url);
    }
    syncRTE(ed);
  }
  function doUploadVideo(input) {
    var file = input.files[0], path = input.dataset.upv, note = input.closest(".fld").querySelector("[data-note]");
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { note.textContent = "Terlalu besar (" + (file.size / 1048576).toFixed(1) + " MB). Maksimal 15 MB; untuk video panjang pakai YouTube."; input.value = ""; return; }
    note.textContent = "Memproses…";
    file.arrayBuffer().then(function (buf) {
      var ext = /webm$/i.test(file.name) ? "webm" : "mp4";
      var np = "assets/video/" + slug(file.name.replace(/\.[^.]+$/, "")) + "-" + Date.now().toString(36) + "." + ext;
      pending[np] = { b64: b64encodeBytes(buf), preview: "" };
      setPath(path, np); markDirty();
      var ti = document.querySelector("input[data-path=\"" + path + "\"]"); if (ti) ti.value = np;
      note.textContent = "Siap diunggah (" + (buf.byteLength / 1048576).toFixed(1) + " MB). Tekan “Simpan & publikasikan”.";
    }).catch(function (err) { note.textContent = "Gagal: " + err.message; });
  }
  function setFromEl(el) {
    var t = el.dataset.ft, raw = el.value, v;
    if (t === "num") v = raw === "" ? undefined : Number(raw);
    else if (t === "lines") v = raw.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    else if (t === "kv") v = textToKv(raw);
    else v = (raw === "" && el.dataset.opt) ? undefined : raw;
    setPath(el.dataset.path, v);
    markDirty();
  }

  /* ---------------- views ---------------- */
  function renderLogin(err) {
    app.innerHTML = "<div class='adm-login'><h1>Admin situs</h1>" +
      "<p class='muted'>Halaman ini mengubah isi situs dengan menyimpan perubahan langsung ke repo GitHub Anda. Tanpa token yang punya izin tulis, tidak ada yang bisa mengubah apa pun.</p>" +
      "<div class='adm-warn'><b>Buat token sekali saja (±5 menit)</b><ol>" +
      "<li>Buka <a href='https://github.com/settings/personal-access-tokens/new' target='_blank' rel='noopener'>github.com/settings/personal-access-tokens/new</a>.</li>" +
      "<li>Token name: <i>admin situs</i>. Expiration: <i>90 days</i>.</li>" +
      "<li>Repository access: <i>Only select repositories</i>, pilih <b>" + esc(cfg.repo) + "</b>.</li>" +
      "<li>Permissions &rarr; Repository permissions: <b>Contents = Read and write</b> (opsional: Pages = Read-only).</li>" +
      "<li>Klik <i>Generate token</i>, salin (awalan <code>github_pat_</code>), tempel di bawah.</li></ol>" +
      "<p class='muted' style='margin:8px 0 0'>Token hanya disimpan di browser ini. Jangan dibagikan. Jika hilang atau bocor, hapus di halaman token GitHub.</p></div>" +
      "<div class='adm-row'><label>Token</label><input id='tok' type='password' autocomplete='off' placeholder='github_pat_…' value='" + esc(token) + "'></div>" +
      "<div class='grid2'><div class='adm-row'><label>Pemilik repo</label><input id='own' type='text' value='" + esc(cfg.owner) + "'></div><div class='adm-row'><label>Nama repo</label><input id='rep' type='text' value='" + esc(cfg.repo) + "'></div><div class='adm-row'><label>Branch</label><input id='brn' type='text' value='" + esc(cfg.branch) + "'></div></div>" +
      "<p class='adm-err' id='lerr'>" + esc(err || "") + "</p><div><button class='btn primary' id='go'>Sambungkan</button></div></div>";
    $("#go").onclick = connect;
    $("#tok").addEventListener("keydown", function (e) { if (e.key === "Enter") connect(); });
  }
  function connect() {
    token = $("#tok").value.trim(); cfg.owner = $("#own").value.trim(); cfg.repo = $("#rep").value.trim(); cfg.branch = $("#brn").value.trim() || "main";
    if (!token) { $("#lerr").textContent = "Isi token dulu."; return; }
    $("#go").disabled = true; $("#go").textContent = "Menyambung…";
    api(rp("")).then(function (r) {
      if (!r.permissions || !r.permissions.push) throw new Error("Token ini tidak punya izin tulis ke " + cfg.owner + "/" + cfg.repo + ". Pastikan Contents = Read and write.");
      LS.set("adm-token", token); LS.set("adm-cfg", JSON.stringify(cfg));
      return loadData();
    }).then(renderShell).catch(function (e) {
      var msg = e.status === 401 ? "Token ditolak (salah atau kedaluwarsa)." : e.status === 404 ? "Repo atau branch tidak ditemukan, atau token tidak punya akses ke repo ini." : e.message;
      renderLogin(msg);
    });
  }
  function loadData() {
    return api(rp("/contents/assets/data.js?ref=" + encodeURIComponent(cfg.branch))).then(function (r) {
      D = parseData(b64decode(r.content)); base = JSON.stringify(D); pending = {}; dirty = false;
    });
  }
  function renderShell() {
    var nav = SECTIONS.map(function (s) { return s.sep ? "<div class='sep'>" + esc(s.sep) + "</div>" : s.nav === false ? "" : "<button data-sec='" + s.id + "'" + (s.id === section || (s.tabs && byId(section).tabs === s.tabs) ? " aria-current='page'" : "") + ">" + esc(s.label) + "</button>"; }).join("");
    app.innerHTML = "<div class='adm-shell'><aside class='adm-side'><h2>R—A<sup style='font-size:9px'>®</sup></h2><nav class='adm-nav'>" + nav + "</nav></aside>" +
      "<main class='adm-main'><div class='adm-top'><span class='status mono' id='status'></span>" +
      "<a class='btn' href='index.html' target='_blank' rel='noopener'>Lihat situs</a><button class='btn' id='discard'>Buang perubahan</button><button class='btn primary' id='pub'>Simpan &amp; publikasikan</button><button class='btn' id='out'>Keluar</button></div><div id='view'></div></main></div>";
    app.querySelector(".adm-nav").onclick = function (e) { var b = e.target.closest("button[data-sec]"); if (b) { section = b.dataset.sec; renderShell(); } };
    $("#pub").onclick = publish; $("#discard").onclick = discard; $("#out").onclick = function () { if (dirty && !confirmOnce($("#out"), "Ada perubahan, keluar?")) return; LS.del("adm-token"); token = ""; D = null; renderLogin(); };
    renderSection(); updateStatus();
    var v = $("#view");
    v.addEventListener("input", onEdit); v.addEventListener("change", onEdit);
    v.addEventListener("click", onClick);
    v.addEventListener("keydown", function (e) {
      var sel = v.querySelector(".rte-ed .sel"); if (!sel) return;
      var ed = sel.closest(".rte-ed");
      if (e.target.closest && e.target.closest("figcaption")) return;                 // typing a caption
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault(); sel.remove(); if (!ed.firstChild) ed.innerHTML = "<p><br></p>"; syncRTE(ed);
      } else if (e.key === "Escape") sel.classList.remove("sel");
      else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1) sel.classList.remove("sel");   // started typing: just deselect
    });
    v.addEventListener("mousedown", function (e) { if (e.target.closest("button[data-cmd],button[data-fsz],button[data-fal],button[data-fdel],button[data-fmv]")) e.preventDefault(); });   // keep the text selection while using the toolbar
    v.addEventListener("paste", function (e) {
      var ed = e.target.closest && e.target.closest(".rte-ed"); if (!ed) return;
      e.preventDefault();
      var cd = e.clipboardData, html = cd.getData("text/html"), txt = cd.getData("text/plain");
      if (html) document.execCommand("insertHTML", false, RT.clean(html));
      else document.execCommand("insertText", false, txt);
      syncRTE(ed);
    });
  }
  // display order for sorted sections: newest first (by date / year, ties: added later = higher); real array index is kept in data-i
  function order(s, arr) {
    var idx = arr.map(function (_, i) { return i; }).filter(function (i) { return !s.where || Object.keys(s.where).every(function (k) { return arr[i][k] === s.where[k]; }); });
    if (!s.sort) return idx;
    return idx.sort(function (a, b) {
      if (s.sort !== "new") { var x = arr[a][s.sort], y = arr[b][s.sort]; if (x !== y) return (x < y) ? 1 : -1; }
      return b - a;
    });
  }
  function renderSection() {
    var s = byId(section), v = $("#view"), h = "<h1>" + esc(s.title) + "</h1>" + (s.tabs ? "<div class='tabs'>" + s.tabs.map(function (t) { var ts = byId(t[0]), n = order(ts, getPath(ts.key) || []).length; return "<button class='tab' data-tab='" + t[0] + "'" + (t[0] === s.id ? " aria-current='page'" : "") + ">" + esc(t[1]) + " <span class='muted mono'>" + n + "</span></button>"; }).join("") + "</div>" : "") + (s.hint ? "<p class='hint'>" + esc(s.hint) + "</p>" : "");
    if (s.type === "obj") h += "<div class='grid2'>" + s.fields.map(function (fd) { return fieldHTML(fd, fd.k); }).join("") + "</div>";
    else {
      var arr = getPath(s.key) || [], ord = order(s, arr), pages = Math.max(1, Math.ceil(ord.length / PER)), pg = Math.min(Math.max(pageNo[s.id] || 0, 0), pages - 1);
      pageNo[s.id] = pg;
      var pager = pages > 1 ? "<div class='pager'><button class='btn small' data-pg='" + (pg - 1) + "'" + (pg === 0 ? " disabled" : "") + ">← Baru</button><span class='muted mono'>Halaman " + (pg + 1) + " / " + pages + "</span><button class='btn small' data-pg='" + (pg + 1) + "'" + (pg >= pages - 1 ? " disabled" : "") + ">Lama →</button></div>" : "";
      h += (s.sort ? "<p class='muted mono' style='margin:0 0 12px'>Terbaru di atas · 10 item per halaman</p>" : "") + pager;
      h += ord.slice(pg * PER, pg * PER + PER).map(function (i) {
        var it = arr[i], pos = ord.indexOf(i), first = pos === 0, last = pos === ord.length - 1;
        var mv = s.sort ? "" : "<span class='sact'><button type='button' data-act='top' title='Pindah ke paling atas'" + (first ? " disabled" : "") + ">Atas</button><button type='button' data-act='up' title='Naik satu posisi'" + (first ? " disabled" : "") + ">↑</button><button type='button' data-act='down' title='Turun satu posisi'" + (last ? " disabled" : "") + ">↓</button></span>";
        return "<details class='card' data-i='" + i + "'" + (openCards[s.id + i] ? " open" : "") + "><summary><span class='t'>" + esc(s.itemTitle(it)) + "</span><span class='sub'>" + esc(s.itemSub ? s.itemSub(it) : "") + "</span>" + mv + "</summary><div class='body'><div class='grid2'>" +
          s.fields.map(function (fd) { return fieldHTML(fd, s.key + "." + i + "." + fd.k); }).join("") +
          "</div><div class='acts'><button class='btn small' data-act='dup'>Gandakan</button><button class='btn small danger' data-act='del'>Hapus</button></div></div></details>";
      }).join("") + pager + "<p><button class='btn' data-act='add'>+ Tambah</button> <span class='muted mono'>" + ord.length + " item</span></p>";
    }
    v.innerHTML = h;
    decorateRTE(v);
  }
  function onEdit(e) {
    var el = e.target;
    if (el.classList && el.classList.contains("rte-ed")) { syncRTE(el); return; }
    if (el.type === "file") { if (el.files && el.files[0]) { if (el.dataset.gup) doGalleryUpload(el); else if (el.dataset.upv) doUploadVideo(el); else doUpload(el); } return; }
    if (!el.dataset.path) return;
    if (e.type === "input" && el.tagName === "SELECT") return;
    setFromEl(el);
    if (el.dataset.re) { renderSection(); return; }
    var cs = byId(section);
    if (cs.where && el.tagName === "SELECT" && /\.status$/.test(el.dataset.path)) { renderSection(); return; }
    var card = el.closest(".card");
    if (card) { var s = byId(section), it = getPath(s.key)[+card.dataset.i]; card.querySelector(".t").textContent = s.itemTitle(it); card.querySelector(".sub").textContent = s.itemSub ? s.itemSub(it) : ""; }
    if (el.dataset.path && el.closest(".imgf")) { var pv = el.closest(".imgf").querySelector(".pv"); if (pv && pv.tagName === "IMG") pv.src = el.value; }
  }
  var confirmTimers = new WeakMap();
  function confirmOnce(btn, txt) {
    if (confirmTimers.has(btn)) { clearTimeout(confirmTimers.get(btn)); confirmTimers.delete(btn); return true; }
    var old = btn.textContent; btn.textContent = txt || "Yakin?";
    confirmTimers.set(btn, setTimeout(function () { btn.textContent = old; confirmTimers.delete(btn); }, 3000));
    return false;
  }
  function onClick(e) {
    // click an image / GIF / video inside the editor to select it (then Backspace/Delete removes it)
    var media = e.target.closest && e.target.closest(".rte-ed figure, .rte-ed .rt-video");
    document.querySelectorAll(".rte-ed .sel").forEach(function (x) { if (x !== media) x.classList.remove("sel"); });
    if (media && !e.target.closest("button, figcaption")) { media.classList.add("sel"); media.closest(".rte-ed").focus({ preventScroll: true }); return; }
    var tb = e.target.closest("button[data-tab]");
    if (tb) { section = tb.dataset.tab; renderShell(); return; }
    var pb = e.target.closest("button[data-pg]");
    if (pb && !pb.disabled) { pageNo[section] = +pb.dataset.pg; renderSection(); window.scrollTo(0, 0); return; }
    var rb = e.target.closest("button[data-cmd]");
    if (rb) { rteCmd(rb); return; }
    var gb = e.target.closest("button[data-gact]");
    if (gb && !gb.disabled) { galleryAction(gb); return; }
    var mb = e.target.closest("button[data-fdel],button[data-fmv]");
    if (mb) { mediaAction(mb); return; }
    var fb = e.target.closest("button[data-fsz],button[data-fal]");
    if (fb) { figAction(fb); return; }
    var bb = e.target.closest("button[data-bact]");
    if (bb && !bb.disabled) { blockAction(bb); return; }
    var b = e.target.closest("button[data-act]"); if (!b) return;
    if (b.closest("summary")) e.preventDefault();
    var s = byId(section), arr = getPath(s.key), act = b.dataset.act, card = b.closest(".card"), i = card ? +card.dataset.i : -1;
    // remember open cards
    document.querySelectorAll(".card").forEach(function (c) { openCards[s.id + c.dataset.i] = c.open; });
    var focus = -1;
    if (act === "add") {
      var nb = JSON.parse(JSON.stringify(s.blank));
      if (s.addTop) { arr.unshift(nb); focus = 0; } else { arr.push(nb); focus = arr.length - 1; }
      openCards = {}; openCards[s.id + focus] = true;
    }
    else if (act === "del") { if (!confirmOnce(b)) return; arr.splice(i, 1); openCards = {}; }
    else if (act === "dup") { arr.splice(i + 1, 0, JSON.parse(JSON.stringify(arr[i]))); openCards = {}; openCards[s.id + (i + 1)] = true; focus = i + 1; }
    else if (act === "top") {
      if (i === 0) return;
      var fl = arr.map(function (_, k) { return !!openCards[s.id + k]; }); fl.unshift(fl.splice(i, 1)[0]);
      arr.unshift(arr.splice(i, 1)[0]); openCards = {}; fl.forEach(function (v, k) { if (v) openCards[s.id + k] = true; }); focus = 0;
    }
    else if (act === "up" || act === "down") {
      var o = order(s, arr), pos = o.indexOf(i), j = o[pos + (act === "up" ? -1 : 1)];
      if (j === undefined) return;
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      var oi = !!openCards[s.id + i], oj = !!openCards[s.id + j]; openCards[s.id + i] = oj; openCards[s.id + j] = oi; focus = j;
    }
    else return;
    if (focus > -1) pageNo[s.id] = Math.max(0, Math.floor(order(s, arr).indexOf(focus) / PER));   // follow the item to its new page
    var sy = window.scrollY; markDirty(); renderSection(); if (act === "up" || act === "down" || act === "top") window.scrollTo(0, sy);
  }

  /* ---------------- image upload ---------------- */
  var slug = function (s) { return (s || "foto").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "foto"; };
  // GIF / WebP / SVG are kept exactly as they are (re-encoding would kill the animation); other photos are resized to JPEG
  var PASS = /^image\/(gif|webp|svg\+xml)$/;
  function prepImage(file, max, crop) {
    if (PASS.test(file.type)) {
      if (file.size > 8 * 1048576) return Promise.reject(new Error("Berkasnya " + (file.size / 1048576).toFixed(1) + " MB, maksimal 8 MB. Untuk GIF besar: ubah ke MP4 lalu pakai blok Video (mode “Seperti GIF”)."));
      return file.arrayBuffer().then(function (buf) { return { buf: buf, blob: file, ext: file.type === "image/svg+xml" ? "svg" : file.type.slice(6) }; });
    }
    return createImageBitmap(file).then(function (bmp) {
      var sw = bmp.width, sh = bmp.height, sx = 0, sy = 0;
      if (crop === "square") { var q = Math.min(sw, sh); sx = (sw - q) / 2; sy = (sh - q) / 3; sw = sh = q; }
      var sc = Math.min(1, max / Math.max(sw, sh)), w = Math.round(sw * sc), h = Math.round(sh * sc);
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      var cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
      // keep transparency (logos, cut-outs): any see-through pixel means PNG; photos stay small JPEG
      var alpha = false;
      try { var px = cx.getImageData(0, 0, w, h).data; for (var i = 3; i < px.length; i += 4) if (px[i] < 255) { alpha = true; break; } } catch (e) {}
      return new Promise(function (res) { cv.toBlob(function (bl) { res({ bl: bl, ext: alpha ? "png" : "jpg" }); }, alpha ? "image/png" : "image/jpeg", 0.86); });
    }).then(function (o) { return o.bl.arrayBuffer().then(function (buf) { return { buf: buf, blob: o.bl, ext: o.ext }; }); });
  }
  function stageImage(file, dir, r) {
    var np = dir + "/" + slug(file.name.replace(/\.[^.]+$/, "")) + "-" + Date.now().toString(36) + "." + r.ext;
    pending[np] = { b64: b64encodeBytes(r.buf), preview: URL.createObjectURL(r.blob) };
    return np;
  }
  var sizeNote = function (r) {
    var kb = Math.round(r.buf.byteLength / 1024), t = "Siap diunggah (" + (kb > 1024 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB") + "). Tekan “Simpan & publikasikan”.";
    if (r.ext === "gif" && r.buf.byteLength > 2 * 1048576) t += " GIF ini cukup besar; halaman lebih ringan jika diubah ke MP4 dan dipakai di blok Video (mode “Seperti GIF”).";
    return t;
  };
  function doUpload(input) {
    var file = input.files[0], dir = input.dataset.dir, max = +input.dataset.max, crop = input.dataset.crop, path = input.dataset.up;
    var note = input.closest(".col").querySelector("[data-note]"); note.textContent = "Memproses…";
    prepImage(file, max, crop).then(function (r) {
      var np = stageImage(file, dir, r);
      setPath(path, np); markDirty();
      var box = input.closest(".imgf"); box.querySelector("input[type=text]").value = np;
      var pv = box.querySelector(".pv"); if (pv.tagName === "IMG") pv.src = pending[np].preview; else { var im = document.createElement("img"); im.className = "pv"; im.alt = ""; im.src = pending[np].preview; pv.replaceWith(im); }
      note.textContent = sizeNote(r);
    }).catch(function (err) { note.textContent = "Gagal: " + err.message; });
  }

  /* ---------------- dirty / status / publish ---------------- */
  function markDirty() { dirty = JSON.stringify(D) !== base || Object.keys(pending).length > 0; updateStatus(); }
  function updateStatus(msg, cls) {
    var st = $("#status"); if (!st) return;
    st.innerHTML = msg ? esc(msg) : dirty ? "<span class='dirty'>● Ada perubahan yang belum dipublikasikan</span>" : "<span class='muted'>Tersambung ke " + esc(cfg.owner + "/" + cfg.repo + " (" + cfg.branch + ")") + "</span>";
    var p = $("#pub"), d = $("#discard"); if (p) p.disabled = !dirty || busy; if (d) d.disabled = !dirty || busy;
  }
  function toast(msg, err) { var t = document.createElement("div"); t.className = "toast" + (err ? " err" : ""); t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, err ? 7000 : 3500); }
  function discard() {
    if (!confirmOnce($("#discard"), "Yakin buang?")) return;
    D = JSON.parse(base); pending = {}; openCards = {}; dirty = false; renderSection(); updateStatus(); toast("Perubahan dibuang.");
  }
  function publish() {
    if (!dirty || busy) return;
    busy = true; updateStatus("Mempublikasikan…");
    var files = [{ path: "assets/data.js", content: b64encodeText(serialize(D)) }];
    // only upload images that are still referenced
    var used = JSON.stringify(D);
    Object.keys(pending).forEach(function (p) { if (used.indexOf(p) > -1) files.push({ path: p, content: pending[p].b64 }); });
    var headSha, baseTree;
    api(rp("/git/ref/heads/" + cfg.branch)).then(function (r) { headSha = r.object.sha; return api(rp("/git/commits/" + headSha)); })
      .then(function (c) { baseTree = c.tree.sha; return Promise.all(files.map(function (fl) { return api(rp("/git/blobs"), { method: "POST", body: { content: fl.content, encoding: "base64" } }).then(function (b) { return { path: fl.path, mode: "100644", type: "blob", sha: b.sha }; }); })); })
      .then(function (tree) { return api(rp("/git/trees"), { method: "POST", body: { base_tree: baseTree, tree: tree } }); })
      .then(function (t) { return api(rp("/git/commits"), { method: "POST", body: { message: "Update content via admin (" + files.length + " file" + (files.length > 1 ? "s" : "") + ")", tree: t.sha, parents: [headSha] } }); })
      .then(function (c) { return api(rp("/git/refs/heads/" + cfg.branch), { method: "PATCH", body: { sha: c.sha } }); })
      .then(function () {
        base = JSON.stringify(D); pending = {}; dirty = false; busy = false; updateStatus("Tersimpan. Menunggu situs diperbarui…"); toast("Tersimpan di GitHub."); watchBuild();
      })
      .catch(function (e) { busy = false; updateStatus(); toast("Gagal menyimpan: " + e.message, true); });
  }
  function watchBuild() {
    var n = 0;
    (function poll() {
      api(rp("/pages/builds/latest")).then(function (b) {
        if (b.status === "built") { updateStatus("Situs sudah diperbarui ✓"); setTimeout(function () { if (!dirty) updateStatus(); }, 6000); }
        else if (b.status === "errored") updateStatus("Build GitHub Pages gagal. Cek tab Actions di GitHub.");
        else if (++n < 36) setTimeout(poll, 5000); else updateStatus("Perubahan akan tampil dalam beberapa menit.");
      }).catch(function () { updateStatus("Tersimpan. Perubahan tampil di situs dalam 1–2 menit."); });
    })();
  }
  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  /* ---------------- start ---------------- */
  if (token) {
    app.innerHTML = "<p class='adm-loading'>Menyambung ke GitHub…</p>";
    api(rp("")).then(function (r) { if (!r.permissions || !r.permissions.push) throw new Error("no push"); return loadData(); }).then(renderShell)
      .catch(function (e) { renderLogin(e.status === 401 ? "Token tersimpan sudah tidak berlaku. Masukkan token baru." : ""); });
  } else renderLogin();
})();
