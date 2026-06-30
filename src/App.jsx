// ============================================================
//  Zemora Study Portal — App.jsx
//  Fully wired with Supabase storage + database
//
//  SETUP:
//  1. npm create vite@latest zemora -- --template react
//  2. cd zemora && npm install @supabase/supabase-js
//  3. Replace src/App.jsx with this file
//  4. Create src/supabaseClient.js (see bottom of this file)
//  5. Create .env in project root (see bottom of this file)
//  6. npm run dev  →  test locally
//  7. Push to GitHub → deploy on Vercel
// ============================================================

import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "./supabaseClient";

// ── Constants ────────────────────────────────────────────────
const ADMIN_CREDS = { username: "anil", password: "anil321" };
const SEMESTERS   = [1, 2, 3, 4, 5, 6, 7, 8];
const BUCKET      = "pdfs"; // must match the bucket name you created in Supabase

// ── Supabase helpers ─────────────────────────────────────────
async function fetchAllFiles() {
  const { data, error } = await supabase
    .from("files")
    .select("*")
    .order("upload_date", { ascending: false });
  if (error) { console.error("Fetch error:", error); return []; }
  return data || [];
}

async function uploadFileToDB(file, category) {
  const safeName  = file.name.replace(/\s+/g, "_");
  const filePath  = `${category}/${Date.now()}_${safeName}`;

  // 1. Upload binary to Supabase Storage
  const { error: storageErr } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, file, { contentType: "application/pdf", upsert: false });

  if (storageErr) throw storageErr;

  // 2. Get permanent public URL
  const { data: urlData } = supabase.storage
    .from(BUCKET)
    .getPublicUrl(filePath);

  // 3. Save metadata to database table
  const { data, error: dbErr } = await supabase
    .from("files")
    .insert({
      name       : file.name,
      category,
      file_path  : filePath,
      file_url   : urlData.publicUrl,
    })
    .select()
    .single();

  if (dbErr) throw dbErr;
  return data;
}

async function deleteFileFromDB(id, filePath) {
  await supabase.storage.from(BUCKET).remove([filePath]);
  await supabase.from("files").delete().eq("id", id);
}

async function renameFileInDB(id, newName) {
  const { error } = await supabase
    .from("files")
    .update({ name: newName })
    .eq("id", id);
  if (error) throw error;
}

// ── Toast ─────────────────────────────────────────────────────
function Toast({ msg, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3400);
    return () => clearTimeout(t);
  }, [onClose]);
  const bg = type === "success" ? "#22c55e"
           : type === "error"   ? "#ef4444"
           :                      "#3b82f6";
  return (
    <div style={{
      position: "fixed", bottom: 28, right: 24,
      background: bg, color: "#fff",
      padding: "12px 22px", borderRadius: 10,
      fontWeight: 600, fontSize: 14, zIndex: 9999,
      boxShadow: "0 4px 18px rgba(0,0,0,.18)",
      animation: "fadeInUp .25s both",
    }}>
      {msg}
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────────
function Modal({ children, onClose }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0,
        background: "rgba(0,0,0,.45)", zIndex: 1000,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: "#fff", borderRadius: 16,
          padding: "32px 36px", minWidth: 340, maxWidth: 480, width: "90%",
          boxShadow: "0 8px 40px rgba(0,0,0,.18)", position: "relative",
        }}
      >
        <button
          onClick={onClose}
          style={{ position:"absolute", top:14, right:18, background:"none", border:"none", fontSize:22, cursor:"pointer", color:"#64748b" }}
        >✕</button>
        {children}
      </div>
    </div>
  );
}

// ── Spinner ───────────────────────────────────────────────────
function Spinner() {
  return (
    <div style={{ textAlign: "center", padding: "60px 0", color: "#94a3b8" }}>
      <div style={{ fontSize: 40, marginBottom: 12, animation: "spin 1s linear infinite", display:"inline-block" }}>⏳</div>
      <div>Loading…</div>
    </div>
  );
}

// ── PDF Card ──────────────────────────────────────────────────
function PDFCard({ file, onView, onDownload, isAdmin, onDelete, onRename }) {
  const [renaming, setRenaming] = useState(false);
  const [newName,  setNewName]  = useState(file.name);

  const date = file.upload_date
    ? new Date(file.upload_date).toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" })
    : "";

  return (
    <div style={{
      background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12,
      padding: "16px 20px", display: "flex", alignItems: "center", gap: 14,
      marginBottom: 10, boxShadow: "0 1px 4px rgba(30,64,175,.06)",
    }}>
      <span style={{ fontSize: 28, flexShrink: 0 }}>📄</span>

      <div style={{ flex: 1, minWidth: 0 }}>
        {renaming ? (
          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              style={{ flex:1, border:"1.5px solid #3b82f6", borderRadius:6, padding:"4px 8px", fontSize:14 }}
            />
            <button
              onClick={() => { onRename(file.id, newName); setRenaming(false); }}
              style={{ background:"#3b82f6", color:"#fff", border:"none", borderRadius:6, padding:"4px 12px", cursor:"pointer", fontSize:13 }}
            >Save</button>
            <button
              onClick={() => { setNewName(file.name); setRenaming(false); }}
              style={{ background:"#f1f5f9", border:"none", borderRadius:6, padding:"4px 10px", cursor:"pointer", fontSize:13 }}
            >Cancel</button>
          </div>
        ) : (
          <div style={{ fontWeight:600, color:"#1e3a8a", fontSize:14, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
            {file.name}
          </div>
        )}
        <div style={{ color:"#94a3b8", fontSize:12, marginTop:2 }}>{date}</div>
      </div>

      <div style={{ display:"flex", gap:8, flexShrink:0, flexWrap:"wrap", justifyContent:"flex-end" }}>
        <button
          onClick={() => onView(file)}
          style={{ background:"#eff6ff", color:"#1d4ed8", border:"1.5px solid #bfdbfe", borderRadius:8, padding:"6px 14px", fontSize:13, fontWeight:600, cursor:"pointer" }}
        >View</button>
        <button
          onClick={() => onDownload(file)}
          style={{ background:"#f0fdf4", color:"#15803d", border:"1.5px solid #bbf7d0", borderRadius:8, padding:"6px 14px", fontSize:13, fontWeight:600, cursor:"pointer" }}
        >Download</button>
        {isAdmin && (
          <>
            <button
              onClick={() => setRenaming(true)}
              style={{ background:"#fefce8", color:"#854d0e", border:"1.5px solid #fde68a", borderRadius:8, padding:"6px 10px", fontSize:13, cursor:"pointer" }}
              title="Rename"
            >✏️</button>
            <button
              onClick={() => onDelete(file.id, file.file_path)}
              style={{ background:"#fef2f2", color:"#b91c1c", border:"1.5px solid #fecaca", borderRadius:8, padding:"6px 10px", fontSize:13, cursor:"pointer" }}
              title="Delete"
            >🗑️</button>
          </>
        )}
      </div>
    </div>
  );
}

// ── PDF Viewer (full-screen iframe) ───────────────────────────
function PDFViewer({ file, onClose }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.75)", zIndex:2000, display:"flex", flexDirection:"column" }}>
      <div style={{ background:"#1e3a8a", color:"#fff", padding:"14px 24px", display:"flex", alignItems:"center", gap:16 }}>
        <span style={{ fontWeight:700, fontSize:16, flex:1, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
          📄 {file.name}
        </span>
        <button
          onClick={onClose}
          style={{ background:"rgba(255,255,255,.15)", color:"#fff", border:"none", borderRadius:8, padding:"7px 18px", cursor:"pointer", fontWeight:600, flexShrink:0 }}
        >✕ Close</button>
      </div>
      <div style={{ flex:1, overflow:"hidden" }}>
        {/* Use file_url (Supabase public URL) for viewing */}
        <iframe
          src={file.file_url}
          style={{ width:"100%", height:"100%", border:"none" }}
          title={file.name}
        />
      </div>
    </div>
  );
}

// ── Navbar ────────────────────────────────────────────────────
function Navbar({ page, setPage, isAdmin, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const links = [
    { id:"home",     label:"Home" },
    { id:"syllabus", label:"Syllabus" },
    { id:"courses",  label:"Course Material" },
  ];
  return (
    <nav style={{
      background:"linear-gradient(90deg,#1e3a8a 0%,#1d4ed8 100%)",
      color:"#fff", position:"sticky", top:0, zIndex:500,
      boxShadow:"0 2px 12px rgba(30,58,138,.25)",
    }}>
      <div style={{ maxWidth:1100, margin:"0 auto", display:"flex", alignItems:"center", padding:"0 24px", height:62 }}>

        {/* Logo */}
        <div style={{ display:"flex", alignItems:"center", gap:10, flex:1, minWidth:0 }}>
          <span style={{ fontSize:26, flexShrink:0 }}>📚</span>
          <span style={{ fontWeight:800, fontSize:18, letterSpacing:"-.3px", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
            Zemora Study Portal
          </span>
        </div>

        {/* Desktop links */}
        <div style={{ display:"flex", gap:4, alignItems:"center" }} className="nav-links">
          {links.map(l => (
            <button
              key={l.id}
              onClick={() => setPage(l.id)}
              style={{ background: page===l.id ? "rgba(255,255,255,.18)" : "none", color:"#fff", border:"none", borderRadius:8, padding:"8px 16px", cursor:"pointer", fontWeight: page===l.id ? 700 : 500, fontSize:15 }}
            >{l.label}</button>
          ))}
          {isAdmin ? (
            <>
              <button
                onClick={() => setPage("admin")}
                style={{ background: page==="admin" ? "rgba(255,255,255,.18)" : "none", color:"#fff", border:"none", borderRadius:8, padding:"8px 16px", cursor:"pointer", fontWeight:600, fontSize:15 }}
              >⚙️ Dashboard</button>
              <button
                onClick={onLogout}
                style={{ background:"rgba(255,255,255,.12)", color:"#fff", border:"1.5px solid rgba(255,255,255,.3)", borderRadius:8, padding:"7px 14px", cursor:"pointer", fontWeight:600, fontSize:14 }}
              >Logout</button>
            </>
          ) : (
            <button
              onClick={() => setPage("login")}
              style={{ background:"rgba(255,255,255,.12)", color:"#fff", border:"1.5px solid rgba(255,255,255,.3)", borderRadius:8, padding:"7px 14px", cursor:"pointer", fontWeight:600, fontSize:14 }}
            >🔒 Upload (Admin)</button>
          )}
        </div>

        {/* Hamburger */}
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="hamburger"
          style={{ display:"none", background:"none", border:"none", color:"#fff", fontSize:26, cursor:"pointer" }}
        >☰</button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div style={{ background:"#1e3a8a", padding:"8px 24px 16px" }}>
          {links.map(l => (
            <div
              key={l.id}
              onClick={() => { setPage(l.id); setMenuOpen(false); }}
              style={{ color:"#fff", padding:"10px 0", cursor:"pointer", fontWeight:600, borderBottom:"1px solid rgba(255,255,255,.1)" }}
            >{l.label}</div>
          ))}
          <div
            onClick={() => { setPage(isAdmin ? "admin" : "login"); setMenuOpen(false); }}
            style={{ color:"#fff", padding:"10px 0", cursor:"pointer", fontWeight:600 }}
          >{isAdmin ? "⚙️ Dashboard" : "🔒 Upload (Admin)"}</div>
          {isAdmin && (
            <div
              onClick={() => { onLogout(); setMenuOpen(false); }}
              style={{ color:"#fca5a5", padding:"10px 0", cursor:"pointer", fontWeight:600 }}
            >Logout</div>
          )}
        </div>
      )}
    </nav>
  );
}

// ── Home Page ─────────────────────────────────────────────────
function HomePage({ setPage }) {
  const features = [
    { icon:"📖", title:"Syllabus Library",     desc:"Access up-to-date syllabus documents for any course, anytime.",          action:"syllabus" },
    { icon:"🗂️", title:"Semester Materials",   desc:"Browse study materials organised by semester, all in one place.",         action:"courses"  },
    { icon:"🔍", title:"Smart Search",         desc:"Find any PDF instantly by name across all categories."                              },
    { icon:"📥", title:"Easy Downloads",       desc:"Download PDFs directly to your device with a single click."                         },
  ];
  return (
    <div>
      {/* Hero */}
      <div style={{ background:"linear-gradient(135deg,#1e3a8a 0%,#1d4ed8 55%,#3b82f6 100%)", color:"#fff", padding:"72px 24px 56px", textAlign:"center" }}>
        <div style={{ animation:"fadeInUp .6s both" }}>
          <div style={{ fontSize:64, marginBottom:16 }}>📚</div>
          <h1 style={{ fontSize:"clamp(2rem,5vw,3.2rem)", fontWeight:800, margin:"0 0 16px", lineHeight:1.18 }}>
            Welcome to Zemora Study Portal
          </h1>
          <p style={{ fontSize:18, opacity:.88, maxWidth:580, margin:"0 auto 32px", lineHeight:1.65 }}>
            Your One-Stop Destination for Study Materials, Syllabus, and Learning Resources.
          </p>
          <div style={{ display:"flex", gap:14, justifyContent:"center", flexWrap:"wrap" }}>
            <button
              onClick={() => setPage("syllabus")}
              style={{ background:"#fff", color:"#1d4ed8", border:"none", borderRadius:10, padding:"13px 28px", fontSize:16, fontWeight:700, cursor:"pointer" }}
            >View Syllabus</button>
            <button
              onClick={() => setPage("courses")}
              style={{ background:"rgba(255,255,255,.15)", color:"#fff", border:"2px solid rgba(255,255,255,.6)", borderRadius:10, padding:"13px 28px", fontSize:16, fontWeight:700, cursor:"pointer" }}
            >Course Materials</button>
          </div>
        </div>
      </div>

      {/* Feature cards */}
      <div style={{ maxWidth:1000, margin:"0 auto", padding:"56px 24px" }}>
        <h2 style={{ textAlign:"center", color:"#1e3a8a", fontWeight:700, fontSize:26, marginBottom:36 }}>
          Everything You Need to Study Smarter
        </h2>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))", gap:22 }}>
          {features.map((f, i) => (
            <div
              key={i}
              onClick={() => f.action && setPage(f.action)}
              style={{ background:"#fff", border:"1.5px solid #e0e7ff", borderRadius:16, padding:"28px 22px", textAlign:"center", cursor: f.action ? "pointer" : "default", transition:"box-shadow .2s,transform .2s", boxShadow:"0 2px 10px rgba(30,58,138,.07)" }}
              onMouseEnter={e => { e.currentTarget.style.boxShadow="0 8px 28px rgba(30,58,138,.15)"; e.currentTarget.style.transform="translateY(-4px)"; }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow="0 2px 10px rgba(30,58,138,.07)"; e.currentTarget.style.transform="none"; }}
            >
              <div style={{ fontSize:42, marginBottom:12 }}>{f.icon}</div>
              <div style={{ fontWeight:700, color:"#1e3a8a", fontSize:16, marginBottom:8 }}>{f.title}</div>
              <div style={{ color:"#64748b", fontSize:14, lineHeight:1.55 }}>{f.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Syllabus Page ─────────────────────────────────────────────
function SyllabusPage({ files, loading, isAdmin, onView, onDownload, onDelete, onRename, searchQuery }) {
  const syllabus = files.filter(f =>
    f.category === "syllabus" &&
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  return (
    <div style={{ maxWidth:820, margin:"0 auto", padding:"40px 24px" }}>
      <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:28 }}>
        <span style={{ fontSize:40 }}>📋</span>
        <div>
          <h1 style={{ color:"#1e3a8a", fontWeight:800, fontSize:26, margin:0 }}>Syllabus</h1>
          <p style={{ color:"#64748b", margin:"4px 0 0", fontSize:14 }}>{syllabus.length} document{syllabus.length !== 1 ? "s" : ""} available</p>
        </div>
      </div>
      {loading ? <Spinner /> : syllabus.length === 0 ? (
        <div style={{ textAlign:"center", color:"#94a3b8", padding:"60px 0", fontSize:16 }}>
          <div style={{ fontSize:48, marginBottom:12 }}>📭</div>
          {searchQuery ? `No results for "${searchQuery}"` : "No syllabus uploaded yet."}
        </div>
      ) : syllabus.map(f => (
        <PDFCard key={f.id} file={f} isAdmin={isAdmin} onView={onView} onDownload={onDownload} onDelete={onDelete} onRename={onRename} />
      ))}
    </div>
  );
}

// ── Courses Page ──────────────────────────────────────────────
function CoursesPage({ files, loading, isAdmin, onView, onDownload, onDelete, onRename, searchQuery }) {
  const [activeSem, setActiveSem] = useState(null);

  if (activeSem !== null) {
    const semFiles = files.filter(f =>
      f.category === `semester${activeSem}` &&
      f.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return (
      <div style={{ maxWidth:820, margin:"0 auto", padding:"40px 24px" }}>
        <button
          onClick={() => setActiveSem(null)}
          style={{ background:"none", border:"none", color:"#1d4ed8", fontWeight:600, fontSize:15, cursor:"pointer", marginBottom:20 }}
        >← Back to Semesters</button>
        <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:28 }}>
          <span style={{ fontSize:40 }}>📘</span>
          <div>
            <h1 style={{ color:"#1e3a8a", fontWeight:800, fontSize:26, margin:0 }}>Semester {activeSem}</h1>
            <p style={{ color:"#64748b", margin:"4px 0 0", fontSize:14 }}>{semFiles.length} document{semFiles.length !== 1 ? "s" : ""}</p>
          </div>
        </div>
        {loading ? <Spinner /> : semFiles.length === 0 ? (
          <div style={{ textAlign:"center", color:"#94a3b8", padding:"60px 0", fontSize:16 }}>
            <div style={{ fontSize:48, marginBottom:12 }}>📭</div>
            {searchQuery ? `No results for "${searchQuery}"` : "No study materials uploaded."}
          </div>
        ) : semFiles.map(f => (
          <PDFCard key={f.id} file={f} isAdmin={isAdmin} onView={onView} onDownload={onDownload} onDelete={onDelete} onRename={onRename} />
        ))}
      </div>
    );
  }

  return (
    <div style={{ maxWidth:1000, margin:"0 auto", padding:"40px 24px" }}>
      <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:32 }}>
        <span style={{ fontSize:40 }}>🗂️</span>
        <div>
          <h1 style={{ color:"#1e3a8a", fontWeight:800, fontSize:26, margin:0 }}>Course Material</h1>
          <p style={{ color:"#64748b", margin:"4px 0 0", fontSize:14 }}>Browse study materials by semester</p>
        </div>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:18 }}>
        {SEMESTERS.map(sem => {
          const count = files.filter(f => f.category === `semester${sem}`).length;
          return (
            <div
              key={sem}
              onClick={() => setActiveSem(sem)}
              style={{ background:"#fff", border:"1.5px solid #dbeafe", borderRadius:14, padding:"26px 20px", textAlign:"center", cursor:"pointer", transition:"box-shadow .2s,transform .2s", boxShadow:"0 2px 8px rgba(30,58,138,.06)" }}
              onMouseEnter={e => { e.currentTarget.style.boxShadow="0 8px 24px rgba(30,58,138,.14)"; e.currentTarget.style.transform="translateY(-3px)"; }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow="0 2px 8px rgba(30,58,138,.06)"; e.currentTarget.style.transform="none"; }}
            >
              <div style={{ background:"#eff6ff", borderRadius:12, width:54, height:54, display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 14px", fontSize:26 }}>📘</div>
              <div style={{ fontWeight:800, color:"#1e3a8a", fontSize:17, marginBottom:4 }}>Semester {sem}</div>
              <div style={{ color:"#94a3b8", fontSize:13 }}>{count} file{count !== 1 ? "s" : ""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Admin Dashboard ───────────────────────────────────────────
function AdminDashboard({ files, onUpload, onDelete, onRename, onView, onDownload }) {
  const [category,     setCategory]     = useState("syllabus");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading,    setUploading]    = useState(false);
  const [progress,     setProgress]     = useState(0);
  const [filter,       setFilter]       = useState("all");
  const [confirmDel,   setConfirmDel]   = useState(null); // { id, filePath }
  const fileRef = useRef();

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true); setProgress(10);
    try {
      await onUpload(selectedFile, category);
      setProgress(100);
    } catch (err) {
      console.error(err);
    } finally {
      setUploading(false); setProgress(0);
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const displayFiles = filter === "all"
    ? files
    : files.filter(f => f.category === filter);

  const catLabel = cat =>
    cat === "syllabus" ? "Syllabus" : `Semester ${cat.replace("semester", "")}`;

  return (
    <div style={{ maxWidth:980, margin:"0 auto", padding:"36px 24px" }}>
      {/* Header */}
      <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:32 }}>
        <span style={{ fontSize:36 }}>⚙️</span>
        <div>
          <h1 style={{ color:"#1e3a8a", fontWeight:800, fontSize:26, margin:0 }}>Admin Dashboard</h1>
          <p style={{ color:"#64748b", margin:"4px 0 0" }}>Manage syllabus and course material PDFs</p>
        </div>
      </div>

      {/* Stats */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))", gap:14, marginBottom:36 }}>
        {[
          { label:"Total Files", val: files.length, icon:"📄" },
          { label:"Syllabus",    val: files.filter(f => f.category === "syllabus").length, icon:"📋" },
          { label:"Semesters Active", val: SEMESTERS.filter(s => files.some(f => f.category === `semester${s}`)).length, icon:"📘" },
        ].map((s, i) => (
          <div key={i} style={{ background:"#eff6ff", borderRadius:12, padding:"18px 16px", textAlign:"center" }}>
            <div style={{ fontSize:28, marginBottom:6 }}>{s.icon}</div>
            <div style={{ fontSize:22, fontWeight:800, color:"#1d4ed8" }}>{s.val}</div>
            <div style={{ fontSize:12, color:"#64748b", fontWeight:600 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Upload panel */}
      <div style={{ background:"#fff", border:"1.5px solid #dbeafe", borderRadius:16, padding:"28px", marginBottom:32 }}>
        <h2 style={{ color:"#1e3a8a", fontWeight:700, fontSize:18, margin:"0 0 20px" }}>Upload PDF</h2>
        <div style={{ display:"flex", gap:12, flexWrap:"wrap", alignItems:"flex-end" }}>
          <div style={{ flex:"1 1 160px" }}>
            <label style={{ fontSize:13, fontWeight:600, color:"#475569", display:"block", marginBottom:6 }}>Category</label>
            <select
              value={category}
              onChange={e => setCategory(e.target.value)}
              style={{ width:"100%", padding:"9px 12px", borderRadius:8, border:"1.5px solid #cbd5e1", fontSize:14 }}
            >
              <option value="syllabus">Syllabus</option>
              {SEMESTERS.map(s => <option key={s} value={`semester${s}`}>Semester {s}</option>)}
            </select>
          </div>
          <div style={{ flex:"2 1 220px" }}>
            <label style={{ fontSize:13, fontWeight:600, color:"#475569", display:"block", marginBottom:6 }}>Select PDF</label>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf"
              onChange={e => setSelectedFile(e.target.files[0])}
              style={{ width:"100%", padding:"8px 10px", borderRadius:8, border:"1.5px solid #cbd5e1", fontSize:13 }}
            />
          </div>
          <button
            onClick={handleUpload}
            disabled={!selectedFile || uploading}
            style={{
              background: selectedFile && !uploading ? "#1d4ed8" : "#94a3b8",
              color:"#fff", border:"none", borderRadius:9,
              padding:"10px 26px", fontWeight:700, fontSize:15,
              cursor: selectedFile && !uploading ? "pointer" : "not-allowed", flexShrink:0,
            }}
          >{uploading ? "Uploading…" : "Upload"}</button>
        </div>

        {/* Progress bar */}
        {uploading && (
          <div style={{ marginTop:16 }}>
            <div style={{ height:6, background:"#dbeafe", borderRadius:99, overflow:"hidden" }}>
              <div style={{ height:"100%", width:`${progress}%`, background:"#1d4ed8", transition:"width .3s", borderRadius:99 }} />
            </div>
            <div style={{ fontSize:12, color:"#64748b", marginTop:6 }}>Uploading to Supabase… {progress}%</div>
          </div>
        )}
      </div>

      {/* File list */}
      <div style={{ background:"#fff", border:"1.5px solid #dbeafe", borderRadius:16, padding:"28px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:18, flexWrap:"wrap" }}>
          <h2 style={{ color:"#1e3a8a", fontWeight:700, fontSize:18, margin:0, flex:1 }}>Uploaded Files</h2>
          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            style={{ padding:"7px 12px", borderRadius:8, border:"1.5px solid #cbd5e1", fontSize:13 }}
          >
            <option value="all">All Categories</option>
            <option value="syllabus">Syllabus</option>
            {SEMESTERS.map(s => <option key={s} value={`semester${s}`}>Semester {s}</option>)}
          </select>
        </div>

        {displayFiles.length === 0 ? (
          <div style={{ textAlign:"center", color:"#94a3b8", padding:"40px 0" }}>
            <div style={{ fontSize:40, marginBottom:10 }}>📭</div>
            No files uploaded yet.
          </div>
        ) : displayFiles.map(f => (
          <div key={f.id}>
            <div style={{ fontSize:11, fontWeight:700, color:"#94a3b8", margin:"10px 0 4px", textTransform:"uppercase", letterSpacing:"1px" }}>
              {catLabel(f.category)}
            </div>
            <PDFCard
              file={f}
              isAdmin={true}
              onView={onView}
              onDownload={onDownload}
              onDelete={(id, filePath) => setConfirmDel({ id, filePath })}
              onRename={onRename}
            />
          </div>
        ))}
      </div>

      {/* Delete confirm */}
      {confirmDel && (
        <Modal onClose={() => setConfirmDel(null)}>
          <div style={{ textAlign:"center" }}>
            <div style={{ fontSize:44, marginBottom:12 }}>🗑️</div>
            <h2 style={{ color:"#1e3a8a", marginBottom:10 }}>Delete this file?</h2>
            <p style={{ color:"#64748b", marginBottom:24 }}>This removes the file from Supabase storage and the database. This cannot be undone.</p>
            <div style={{ display:"flex", gap:12, justifyContent:"center" }}>
              <button
                onClick={() => { onDelete(confirmDel.id, confirmDel.filePath); setConfirmDel(null); }}
                style={{ background:"#ef4444", color:"#fff", border:"none", borderRadius:9, padding:"10px 28px", fontWeight:700, cursor:"pointer" }}
              >Delete</button>
              <button
                onClick={() => setConfirmDel(null)}
                style={{ background:"#f1f5f9", border:"none", borderRadius:9, padding:"10px 24px", fontWeight:600, cursor:"pointer" }}
              >Cancel</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ── Login Page ────────────────────────────────────────────────
function LoginPage({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error,    setError]    = useState("");

  const handleSubmit = () => {
    if (username === ADMIN_CREDS.username && password === ADMIN_CREDS.password) {
      onLogin();
    } else {
      setError("Invalid Admin Username or Password.");
    }
  };

  return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", minHeight:"60vh", padding:"40px 24px" }}>
      <div style={{ background:"#fff", border:"1.5px solid #dbeafe", borderRadius:20, padding:"44px 40px", width:"100%", maxWidth:380, boxShadow:"0 8px 32px rgba(30,58,138,.1)" }}>
        <div style={{ textAlign:"center", marginBottom:28 }}>
          <div style={{ fontSize:48, marginBottom:10 }}>🔒</div>
          <h1 style={{ color:"#1e3a8a", fontWeight:800, fontSize:22, margin:0 }}>Admin Login</h1>
          <p style={{ color:"#64748b", marginTop:6, fontSize:14 }}>Enter your credentials to continue</p>
        </div>

        <label style={{ fontSize:13, fontWeight:600, color:"#475569", display:"block", marginBottom:6 }}>Username</label>
        <input
          value={username}
          onChange={e => setUsername(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSubmit()}
          style={{ width:"100%", padding:"10px 14px", borderRadius:9, border:"1.5px solid #cbd5e1", fontSize:15, marginBottom:16, boxSizing:"border-box" }}
          placeholder="Admin username"
        />

        <label style={{ fontSize:13, fontWeight:600, color:"#475569", display:"block", marginBottom:6 }}>Password</label>
        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSubmit()}
          style={{ width:"100%", padding:"10px 14px", borderRadius:9, border:"1.5px solid #cbd5e1", fontSize:15, marginBottom:20, boxSizing:"border-box" }}
          placeholder="Admin password"
        />

        {error && (
          <div style={{ color:"#b91c1c", background:"#fef2f2", border:"1px solid #fecaca", borderRadius:8, padding:"10px 14px", fontSize:13, marginBottom:16 }}>
            {error}
          </div>
        )}

        <button
          onClick={handleSubmit}
          style={{ width:"100%", background:"#1d4ed8", color:"#fff", border:"none", borderRadius:10, padding:"13px", fontSize:16, fontWeight:700, cursor:"pointer" }}
        >Login</button>
      </div>
    </div>
  );
}

// ── Root App ──────────────────────────────────────────────────
export default function ZemoraPortal() {
  const [page,        setPage]        = useState("home");
  const [isAdmin,     setIsAdmin]     = useState(false);
  const [files,       setFiles]       = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [viewingFile, setViewingFile] = useState(null);
  const [toast,       setToast]       = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type, key: Date.now() });
  }, []);

  // Load files from Supabase on mount
  const fetchFiles = useCallback(async () => {
    setLoading(true);
    const data = await fetchAllFiles();
    setFiles(data);
    setLoading(false);
  }, []);

  useEffect(() => { fetchFiles(); }, [fetchFiles]);

  // ── Handlers ──
  const handleUpload = useCallback(async (file, category) => {
    try {
      const newFile = await uploadFileToDB(file, category);
      setFiles(prev => [newFile, ...prev]);
      showToast("PDF uploaded.");
    } catch (err) {
      console.error(err);
      showToast("Upload failed. Check Supabase config.", "error");
    }
  }, [showToast]);

  const handleDelete = useCallback(async (id, filePath) => {
    try {
      await deleteFileFromDB(id, filePath);
      setFiles(prev => prev.filter(f => f.id !== id));
      showToast("File deleted.", "error");
    } catch (err) {
      console.error(err);
      showToast("Delete failed.", "error");
    }
  }, [showToast]);

  const handleRename = useCallback(async (id, newName) => {
    try {
      await renameFileInDB(id, newName);
      setFiles(prev => prev.map(f => f.id === id ? { ...f, name: newName } : f));
      showToast("File renamed.");
    } catch (err) {
      console.error(err);
      showToast("Rename failed.", "error");
    }
  }, [showToast]);

  const handleView     = useCallback(file => setViewingFile(file), []);
  const handleDownload = useCallback(file => {
    const a   = document.createElement("a");
    a.href    = file.file_url;
    a.download= file.name;
    a.target  = "_blank";
    a.click();
  }, []);

  const handleLogin  = useCallback(() => { setIsAdmin(true);  setPage("admin"); showToast("Welcome, Admin!"); }, [showToast]);
  const handleLogout = useCallback(() => { setIsAdmin(false); setPage("home");  showToast("Logged out.", "info"); }, [showToast]);

  const sharedProps = { files, loading, isAdmin, onView: handleView, onDownload: handleDownload, onDelete: handleDelete, onRename: handleRename, searchQuery };

  return (
    <div style={{ minHeight:"100vh", background:"#f8fafc", fontFamily:"'Inter','Segoe UI',sans-serif", display:"flex", flexDirection:"column" }}>
      <style>{`
        *{box-sizing:border-box}
        button,input,select{font-family:inherit}
        @keyframes fadeInUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @media(max-width:640px){.nav-links{display:none!important}.hamburger{display:block!important}}
      `}</style>

      <Navbar page={page} setPage={setPage} isAdmin={isAdmin} onLogout={handleLogout} />

      <div style={{ flex:1 }}>
        {/* Search bar for Syllabus / Courses pages */}
        {(page === "syllabus" || page === "courses") && (
          <div style={{ background:"#eff6ff", borderBottom:"1px solid #dbeafe", padding:"12px 24px" }}>
            <div style={{ maxWidth:820, margin:"0 auto" }}>
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="🔍  Search PDFs by name…"
                style={{ width:"100%", maxWidth:440, padding:"9px 14px", borderRadius:9, border:"1.5px solid #bfdbfe", fontSize:14, background:"#fff" }}
              />
            </div>
          </div>
        )}

        {page === "home"     && <HomePage setPage={setPage} />}
        {page === "syllabus" && <SyllabusPage {...sharedProps} />}
        {page === "courses"  && <CoursesPage  {...sharedProps} />}
        {page === "login"    && !isAdmin && <LoginPage onLogin={handleLogin} />}
        {page === "admin"    && isAdmin  && (
          <AdminDashboard
            files={files}
            onUpload={handleUpload}
            onDelete={handleDelete}
            onRename={handleRename}
            onView={handleView}
            onDownload={handleDownload}
          />
        )}
        {page === "admin" && !isAdmin && <LoginPage onLogin={handleLogin} />}
      </div>

      <footer style={{ background:"#1e3a8a", color:"#e0e7ff", padding:"28px 24px", textAlign:"center" }}>
        <div style={{ fontSize:20, marginBottom:6 }}>📚 <strong style={{ color:"#fff" }}>Zemora Study Portal</strong></div>
        <div style={{ fontSize:13, marginBottom:10, opacity:.8 }}>Empowering Learning Through Accessible Study Resources</div>
        <div style={{ fontSize:12, opacity:.6 }}>© 2026 Zemora Study Portal. All Rights Reserved.</div>
      </footer>

      {viewingFile && <PDFViewer file={viewingFile} onClose={() => setViewingFile(null)} />}
      {toast && <Toast key={toast.key} msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}


// ============================================================
//  ALSO CREATE THESE TWO FILES IN YOUR PROJECT:
// ============================================================
//
//  📄 src/supabaseClient.js
//  ─────────────────────────
//  import { createClient } from '@supabase/supabase-js'
//
//  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
//  const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY
//
//  export const supabase = createClient(supabaseUrl, supabaseKey)
//
//
//  📄 .env  (in project root, NEVER commit this to GitHub)
//  ─────────────────────────
//  VITE_SUPABASE_URL=https://xxxxxxxxxx.supabase.co
//  VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
//
//  Add .env to your .gitignore file!
//  Add both variables in Vercel → Project Settings → Environment Variables
// ============================================================
