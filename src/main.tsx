import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { enroll, fetchSnapshot, fetchChapters, type Chapter } from "./api.js";
import "./style.css";

type View = "catalog" | "learning" | "summary";
type Snapshot = Awaited<ReturnType<typeof fetchSnapshot>>;
const states = { NOT_STARTED: "未开始", IN_PROGRESS: "进行中", COMPLETED: "已完成" };

function rate(value: number | null) {
  return value === null ? "暂无数据" : `${(value * 100).toFixed(1)}%`;
}

function CourseContents({ courseId, currentSnapshot }: { courseId: string; currentSnapshot: boolean }) {
  const [chapters, setChapters] = useState<Chapter[] | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (chapters) return;
    setLoading(true);
    setError("");
    try {
      setChapters(await fetchChapters(courseId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "目录读取失败。");
    } finally {
      setLoading(false);
    }
  }
  return <div className="contents">
    <button aria-expanded={open} onClick={() => void toggle()}>{open ? "收起课程目录" : "展开课程目录"}</button>
    {open && <div>
      <p className="description">{currentSnapshot ? "当前详情页目录快照" : "讲师录制版目录快照"} · 仅目录，不提供视频播放</p>
      {loading && <p role="status">正在读取目录…</p>}
      {error && <p role="alert">{error} 请收起后重新展开。</p>}
      {chapters?.length === 0 && <p>尚未提供课程目录。</p>}
      {chapters?.map((chapter) => <section key={chapter.id}>
        <h4>{chapter.title}</h4>
        <ol>{chapter.lessons.map((lesson) => <li key={lesson.id}>
          {lesson.title}<span>{lesson.durationSeconds === null ? "时长未提供" :
            `${Math.floor(lesson.durationSeconds / 60)} 分 ${lesson.durationSeconds % 60} 秒`}</span>
        </li>)}</ol>
      </section>)}
    </div>}
  </div>;
}

function App() {
  const [view, setView] = useState<View>("catalog");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<string | null>(null);

  async function refresh() {
    setError("");
    setLoading(true);
    try {
      setSnapshot(await fetchSnapshot());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法读取课程数据。");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void refresh(); }, []);

  async function register(courseId: string) {
    setPending(courseId);
    setError("");
    setNotice("");
    try {
      await enroll(courseId);
      setNotice("报名成功，初始学习进度为未开始。");
      setSnapshot(await fetchSnapshot());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "报名失败，请重试。");
    } finally {
      setPending(null);
    }
  }

  const selected = new Set(snapshot?.learning.map((item) => item.course.id));
  return <div className="app">
    <header>
      <div className="brand">学习与实践<span>课程管理原型</span></div>
      <span className="identity">模拟学员 · 无真实登录</span>
    </header>
    <div className="banner">
      <p className="eyebrow">用 COPILOT 构建 · 用实际结果验证</p>
      <h1>从一门课程，开始下一步学习</h1>
      <p>浏览讲师课程，体验报名、学习进度与管理汇总。</p>
      <p className="disclaimer">课程目录为讲师公开元数据，简介为本地整理摘要；报名与进度均为模拟，不与 LinkedIn Learning 同步。</p>
    </div>
    <nav aria-label="主导航">
      <button aria-current={view === "catalog" ? "page" : undefined} onClick={() => setView("catalog")}>课程目录</button>
      <button aria-current={view === "learning" ? "page" : undefined} onClick={() => setView("learning")}>我的学习</button>
      <button aria-current={view === "summary" ? "page" : undefined} onClick={() => setView("summary")}>管理汇总</button>
    </nav>
    {notice && <div role="status" className="notice">{notice} <button onClick={() => setView("learning")}>查看我的学习</button></div>}
    {error && <div role="alert" className="error">{error} <button onClick={() => void refresh()}>重新读取数据</button></div>}
    {loading && <p role="status">正在读取本地课程数据…</p>}
    {!loading && snapshot && <main>
      {view === "catalog" && <>
        <div className="section-title"><h2>课程目录</h2><span>{snapshot.courses.length} 门课程 · 讲师课程精选</span></div>
        {snapshot.courses.length === 0 && <p>暂无可报名课程。</p>}
        <div className="cards">{snapshot.courses.map((course) => <article key={course.id} className="course">
          <div className="course-meta"><span className="tag">{course.category}</span><span>{course.durationLabel}</span></div>
          <h3>{course.title}</h3>
          <p className="description">{course.summary ?? "课程简介待讲师补充核准。"}</p>
          <p className="instructor">{course.instructors}</p>
          <div className="course-footer">
            <span>{course.releaseLabel}</span>
            <button disabled={pending !== null || selected.has(course.id)} onClick={() => void register(course.id)}>
              {pending === course.id ? "正在报名…" : selected.has(course.id) ? "已报名" : "报名课程"}
            </button>
          </div>
          <a className="source" href={course.sourceUrl} target="_blank" rel="noreferrer">查看来源课程 ↗</a>
          <CourseContents courseId={course.id} currentSnapshot={course.id === "getting-started-with-copilot-in-excel-turning-messy-data-into-actionable-insights"} />
        </article>)}</div>
      </>}
      {view === "learning" && <>
        <div className="section-title"><h2>我的学习</h2><span>模拟进度 · 只读展示</span></div>
        {snapshot.learning.length === 0 && <p>还没有报名课程，请先到课程目录选择一门课。</p>}
        <div className="learning-list">{snapshot.learning.map((item) => <article key={item.id} className="learning-row">
          <div><span className="tag">{item.course.category}</span><h3>{item.course.title}</h3></div>
          {item.progress ? <div className="progress">
            <div><span>{states[item.progress.status]}</span><strong>{item.progress.percentComplete}%</strong></div>
            <progress aria-label={`${item.course.title}学习进度`} value={item.progress.percentComplete} max={100} />
          </div> : <p role="alert">学习进度记录缺失，请检查数据。</p>}
        </article>)}</div>
      </>}
      {view === "summary" && <>
        <div className="section-title"><h2>管理汇总</h2><span>按启用课程统计模拟报名</span></div>
        <div className="metrics">
          <article><p>报名数</p><strong data-testid="enrolled-total">{snapshot.summary.enrolled}</strong></article>
          <article><p>完成数</p><strong data-testid="completed-total">{snapshot.summary.completed}</strong></article>
          <article><p>完成率</p><strong data-testid="completion-rate">{rate(snapshot.summary.rate)}</strong></article>
        </div>
        <p className="explanation">完成率 = 完成报名数 ÷ 唯一报名数；同一学员报名不同课程分别计数。没有报名时显示“暂无数据”。</p>
        <div className="table-scroll"><table><thead><tr><th>课程</th><th>报名数</th><th>完成数</th><th>完成率</th></tr></thead>
          <tbody>{snapshot.summary.courses.map((course) => <tr key={course.courseId}>
            <td>{course.title}</td><td>{course.enrolled}</td><td>{course.completed}</td><td>{rate(course.rate)}</td>
          </tr>)}</tbody></table></div>
      </>}
    </main>}
    <footer>本地教学原型 · 原始课程由所列讲师提供 · 不提供课程视频播放或生产级访问控制</footer>
  </div>;
}

const root = document.getElementById("root");
if (!root) throw new Error("页面缺少应用挂载点。");
createRoot(root).render(<App />);
