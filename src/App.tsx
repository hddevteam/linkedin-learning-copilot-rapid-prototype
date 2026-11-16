import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock3,
  Code2,
  Compass,
  Database,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LoaderCircle,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { demoEmployees, learningStatuses, type Course, type Enrollment, type Employee, type LearningStatus, type Role } from './shared/types.js';

type View = 'catalog' | 'learning' | 'overview' | 'manage';
type CourseForm = Omit<Course, 'slug' | 'archived' | 'enrollmentCount' | 'completedCount' | 'inProgressCount' | 'chapters'>;

const statusNames: Record<LearningStatus, string> = {
  NOT_STARTED: '未开始',
  IN_PROGRESS: '进行中',
  COMPLETED: '已完成',
};

const initialCourseForm: CourseForm = {
  title: '',
  category: '',
  instructors: '',
  durationLabel: '',
  releaseLabel: new Date().toISOString().slice(0, 7),
  summary: '',
  sourceUrl: '',
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? `请求失败 (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(new Date(value));
}

function initials(name: string) {
  return name.slice(0, 1);
}

function CategoryIcon({ category, size = 22 }: { category: string; size?: number }) {
  if (category.includes('Excel')) return <FileSpreadsheet size={size} />;
  if (category.includes('数据库')) return <Database size={size} />;
  if (category.includes('Python') || category.includes('编程')) return <Code2 size={size} />;
  if (category.includes('Office')) return <LayoutDashboard size={size} />;
  return <BookOpen size={size} />;
}

function StatusBadge({ status }: { status: LearningStatus }) {
  return <span className={`status-badge status-${status.toLowerCase()}`}><i />{statusNames[status]}</span>;
}

function App() {
  const [role, setRole] = useState<Role>('employee');
  const [view, setView] = useState<View>('catalog');
  const [employee, setEmployee] = useState<Employee>(demoEmployees[0]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('全部课程');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<Course | null>(null);
  const [detailEnrollments, setDetailEnrollments] = useState<Enrollment[]>([]);
  const [detailBusy, setDetailBusy] = useState(false);
  const [editing, setEditing] = useState<Course | null | 'new'>(null);
  const [adminEmployee, setAdminEmployee] = useState(demoEmployees[0].id);

  const loadData = useCallback(async (nextRole = role, nextEmployee = employee) => {
    setLoading(true);
    setError('');
    try {
      const includeArchived = nextRole === 'admin' ? '?includeArchived=true' : '';
      const [courseList, myEnrollments] = await Promise.all([
        request<Course[]>(`/api/courses${includeArchived}`),
        request<Enrollment[]>(`/api/enrollments?employeeId=${encodeURIComponent(nextEmployee.id)}`),
      ]);
      setCourses(courseList);
      setEnrollments(myEnrollments);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '加载失败，请检查服务状态');
    } finally {
      setLoading(false);
    }
  }, [employee, role]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const categories = useMemo(() => ['全部课程', ...new Set(courses.filter((course) => !course.archived).map((course) => course.category))], [courses]);
  const visibleCourses = useMemo(() => {
    const searchTerm = search.trim().toLocaleLowerCase();
    return courses.filter((course) => {
      const matchesCategory = category === '全部课程' || course.category === category;
      const matchesSearch = !searchTerm || `${course.title} ${course.category} ${course.summary}`.toLocaleLowerCase().includes(searchTerm);
      return matchesCategory && matchesSearch && (role === 'admin' || !course.archived);
    });
  }, [category, courses, role, search]);

  const completedCount = enrollments.filter((item) => item.status === 'COMPLETED').length;
  const inProgressCount = enrollments.filter((item) => item.status === 'IN_PROGRESS').length;
  const activeLearning = enrollments.find((item) => item.status === 'IN_PROGRESS');
  const totalLessons = courses.reduce((total, course) => total + (course.chapters?.reduce((sum, chapter) => sum + chapter.lessons.length, 0) ?? 0), 0);

  function changeRole(nextRole: Role) {
    setRole(nextRole);
    setView(nextRole === 'employee' ? 'catalog' : 'overview');
    setSearch('');
    setCategory('全部课程');
    void loadData(nextRole, employee);
  }

  function changeEmployee(nextId: string) {
    const nextEmployee = demoEmployees.find((person) => person.id === nextId) ?? demoEmployees[0];
    setEmployee(nextEmployee);
    void loadData(role, nextEmployee);
  }

  async function openCourse(course: Course) {
    setDetailBusy(true);
    setDetail(course);
    try {
      const [fullCourse, roster] = await Promise.all([
        request<Course>(`/api/courses/${encodeURIComponent(course.slug)}`),
        request<Enrollment[]>(`/api/enrollments?courseSlug=${encodeURIComponent(course.slug)}`),
      ]);
      setDetail(fullCourse);
      setDetailEnrollments(roster);
    } catch (cause) {
      setToast(cause instanceof Error ? cause.message : '课程详情加载失败');
      setDetail(null);
    } finally {
      setDetailBusy(false);
    }
  }

  async function enroll(course: Course) {
    try {
      await request('/api/enrollments', {
        method: 'POST',
        body: JSON.stringify({ courseSlug: course.slug, employeeId: employee.id, employeeName: employee.name }),
      });
      setToast('报名成功，已加入我的学习');
      await loadData();
      await openCourse(course);
    } catch (cause) {
      setToast(cause instanceof Error ? cause.message : '报名失败');
    }
  }

  async function changeStatus(enrollment: Enrollment, status: LearningStatus) {
    try {
      await request(`/api/enrollments/${enrollment.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setToast('学习状态已更新');
      await loadData();
      if (detail) {
        const roster = await request<Enrollment[]>(`/api/enrollments?courseSlug=${encodeURIComponent(detail.slug)}`);
        setDetailEnrollments(roster);
        const refreshed = await request<Course>(`/api/courses/${encodeURIComponent(detail.slug)}`);
        setDetail(refreshed);
      }
    } catch (cause) {
      setToast(cause instanceof Error ? cause.message : '状态更新失败');
    }
  }

  async function removeEnrollment(enrollment: Enrollment) {
    if (!window.confirm(`确定移除 ${enrollment.employeeName} 的课程报名吗？`)) return;
    try {
      await request(`/api/enrollments/${enrollment.id}`, { method: 'DELETE' });
      setToast('报名记录已移除');
      await loadData();
      if (detail) setDetailEnrollments((current) => current.filter((item) => item.id !== enrollment.id));
    } catch (cause) {
      setToast(cause instanceof Error ? cause.message : '移除失败');
    }
  }

  async function addManualEnrollment(employeeId: string) {
    if (!detail) return;
    const person = demoEmployees.find((item) => item.id === employeeId);
    if (!person) return;
    try {
      await request('/api/enrollments', {
        method: 'POST',
        body: JSON.stringify({ courseSlug: detail.slug, employeeId: person.id, employeeName: person.name }),
      });
      setToast(`已为 ${person.name} 添加报名`);
      await loadData();
      setDetailEnrollments(await request<Enrollment[]>(`/api/enrollments?courseSlug=${encodeURIComponent(detail.slug)}`));
      setDetail(await request<Course>(`/api/courses/${encodeURIComponent(detail.slug)}`));
    } catch (cause) {
      setToast(cause instanceof Error ? cause.message : '报名添加失败');
    }
  }

  async function saveCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await request(editing === 'new' ? '/api/courses' : `/api/courses/${encodeURIComponent(editing.slug)}`, {
        method: editing === 'new' ? 'POST' : 'PATCH',
        body: JSON.stringify(data),
      });
      setEditing(null);
      setToast(editing === 'new' ? '课程已创建' : '课程信息已保存');
      await loadData();
    } catch (cause) {
      setToast(cause instanceof Error ? cause.message : '课程保存失败');
    }
  }

  async function toggleArchive(course: Course) {
    const archived = !course.archived;
    if (!window.confirm(archived ? `确定下架「${course.title}」吗？` : `确定重新上架「${course.title}」吗？`)) return;
    try {
      await request(`/api/courses/${encodeURIComponent(course.slug)}`, {
        method: 'PATCH',
        body: JSON.stringify({ archived }),
      });
      setToast(archived ? '课程已下架' : '课程已重新上架');
      await loadData();
    } catch (cause) {
      setToast(cause instanceof Error ? cause.message : '课程状态更新失败');
    }
  }

  const navItems = role === 'employee'
    ? [{ id: 'catalog' as const, label: '课程广场', icon: Compass }, { id: 'learning' as const, label: '我的学习', icon: BookOpen }]
    : [{ id: 'overview' as const, label: '数据总览', icon: LayoutDashboard }, { id: 'manage' as const, label: '课程管理', icon: Settings2 }];

  const adminTotals = courses.reduce((result, course) => ({
    enrolled: result.enrolled + course.enrollmentCount,
    completed: result.completed + course.completedCount,
    activeCourses: result.activeCourses + Number(!course.archived),
  }), { enrolled: 0, completed: 0, activeCourses: 0 });

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark"><Sparkles size={18} fill="currentColor" /></span>
          <span className="brand-name">知学<span>LEARNING HUB</span></span>
        </a>
        <div className="workspace-label">工作空间</div>
        <div className="workspace-select"><span className="workspace-dot" /> 远山科技 <ChevronDown size={14} /></div>
        <div className="nav-caption">学习中心</div>
        <nav className="side-nav">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={view === id ? 'nav-item active' : 'nav-item'} onClick={() => setView(id)}>
              <Icon size={18} strokeWidth={1.8} /> <span>{label}</span>
              {id === 'learning' && enrollments.length > 0 && <span className="nav-count">{enrollments.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><GraduationCap size={17} /></div>
            <strong>持续学习，持续成长</strong>
            <span>每一次学习，都是向前一步。</span>
          </div>
          <div className="sidebar-profile">
            <div className="avatar avatar-plum">{role === 'employee' ? employee.initials : '培'}</div>
            <div className="profile-copy"><strong>{role === 'employee' ? employee.name : '培训负责人'}</strong><span>{role === 'employee' ? employee.department : '学习发展部'}</span></div>
            <button aria-label="切换角色" className="icon-button profile-menu" onClick={() => changeRole(role === 'employee' ? 'admin' : 'employee')}><ChevronDown size={16} /></button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>远山科技</span><ChevronRight size={14} /><strong>{navItems.find((item) => item.id === view)?.label}</strong></div>
          <div className="topbar-right">
            <span className="environment-tag"><span /> MVP 演示空间</span>
            {role === 'employee' ? (
              <label className="employee-switch"><span>当前员工</span><select value={employee.id} onChange={(event) => changeEmployee(event.target.value)}>{demoEmployees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select><ChevronDown size={13} /></label>
            ) : <span className="admin-chip"><span className="avatar avatar-small">培</span> 培训负责人</span>}
            <span className="topbar-divider" />
            <div className="role-switch" aria-label="切换体验角色">
              <button className={role === 'employee' ? 'selected' : ''} onClick={() => changeRole('employee')}>员工</button>
              <button className={role === 'admin' ? 'selected' : ''} onClick={() => changeRole('admin')}>负责人</button>
            </div>
          </div>
        </header>

        <div className="page-content">
          {error ? (
            <div className="error-state"><div className="empty-icon"><BookOpen size={24} /></div><h2>暂时无法连接学习中心</h2><p>{error}</p><button className="button button-primary" onClick={() => void loadData()}>重新连接</button></div>
          ) : loading ? (
            <div className="loading-state"><LoaderCircle className="spin" size={28} /><span>正在加载学习数据…</span></div>
          ) : role === 'employee' ? (
            <EmployeeView
              view={view}
              employee={employee}
              courses={courses}
              enrollments={enrollments}
              visibleCourses={visibleCourses}
              categories={categories}
              search={search}
              category={category}
              completedCount={completedCount}
              inProgressCount={inProgressCount}
              activeLearning={activeLearning}
              onView={setView}
              onSearch={setSearch}
              onCategory={setCategory}
              onOpen={openCourse}
            />
          ) : view === 'overview' ? (
            <AdminOverview
              courses={courses}
              total={adminTotals}
              onViewCourses={() => setView('manage')}
              onOpen={openCourse}
            />
          ) : (
            <AdminManage
              courses={visibleCourses}
              search={search}
              onSearch={setSearch}
              onCreate={() => setEditing('new')}
              onEdit={(course) => setEditing(course)}
              onOpen={openCourse}
              onArchive={toggleArchive}
            />
          )}
        </div>
      </main>

      {detail && (
        <CourseDialog
          course={detail}
          busy={detailBusy}
          role={role}
          employee={employee}
          enrollments={detailEnrollments}
          currentEnrollment={enrollments.find((item) => item.courseSlug === detail.slug)}
          adminEmployee={adminEmployee}
          onAdminEmployee={setAdminEmployee}
          onClose={() => setDetail(null)}
          onEnroll={() => void enroll(detail)}
          onStatus={changeStatus}
          onRemove={removeEnrollment}
          onManualEnroll={(employeeId) => void addManualEnrollment(employeeId)}
        />
      )}
      {editing && (
        <CourseEditor course={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={saveCourse} />
      )}
      {toast && <div className="toast"><CircleCheck size={17} />{toast}</div>}
    </div>
  );
}

function EmployeeView(props: {
  view: View;
  employee: Employee;
  courses: Course[];
  enrollments: Enrollment[];
  visibleCourses: Course[];
  categories: string[];
  search: string;
  category: string;
  completedCount: number;
  inProgressCount: number;
  activeLearning?: Enrollment;
  onView: (view: View) => void;
  onSearch: (value: string) => void;
  onCategory: (value: string) => void;
  onOpen: (course: Course) => void;
}) {
  const { view, employee, courses, enrollments, visibleCourses, categories, search, category, completedCount, inProgressCount, activeLearning } = props;
  const enrolledCourses = enrollments.map((enrollment) => ({
    enrollment,
    course: courses.find((item) => item.slug === enrollment.courseSlug),
  })).filter((item): item is { enrollment: Enrollment; course: Course } => Boolean(item.course));
  const shownLearningCourses = enrolledCourses.filter(({ course }) =>
    `${course.title} ${course.category}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const catalogCourses = visibleCourses.filter((course) =>
    !enrollments.some((item) => item.courseSlug === course.slug),
  );

  return (
    <>
      <section className="welcome-row">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> 你的学习空间 <span className="eyebrow-star">✳</span></div>
          <h1>早上好，{employee.name}<span className="wave">✦</span></h1>
          <p>给自己一点时间，今天也能有所收获。</p>
        </div>
        <div className="welcome-decoration"><div className="deco-orbit orbit-one" /><div className="deco-orbit orbit-two" /><div className="deco-spark"><Sparkles size={28} /></div><span className="deco-caption">LEARN<br />GROW<br />REPEAT</span></div>
      </section>

      <section className="metric-grid employee-metrics">
        <MetricCard label="已报名课程" value={enrollments.length} unit="门" icon={<BookOpen size={18} />} tone="lavender" note="持续积累中" />
        <MetricCard label="正在学习" value={inProgressCount} unit="门" icon={<Clock3 size={18} />} tone="peach" note="保持你的节奏" />
        <MetricCard label="已完成" value={completedCount} unit="门" icon={<Award size={18} />} tone="mint" note="每一步都算数" />
      </section>

      {view === 'catalog' && (
        <>
          {activeLearning && (
            <section className="continue-card">
              <div className="continue-icon"><Sparkles size={20} /></div>
              <div className="continue-copy"><span>接着学 · 今天继续一点点</span><strong>{activeLearning.course?.title ?? courses.find((course) => course.slug === activeLearning.courseSlug)?.title}</strong></div>
              <StatusBadge status="IN_PROGRESS" />
              <button className="button button-dark" onClick={() => {
                const course = courses.find((item) => item.slug === activeLearning.courseSlug);
                if (course) props.onOpen(course);
              }}>继续学习 <ArrowRight size={15} /></button>
            </section>
          )}
          <section className="section-heading catalog-heading">
            <div><div className="section-kicker">FIND YOUR NEXT SKILL</div><h2>发现一门新课<span className="title-dot">.</span></h2><p>从感兴趣的主题开始，找到适合自己的成长路径。</p></div>
            <button className="text-button" onClick={() => props.onView('learning')}>查看我的学习 <ArrowRight size={15} /></button>
          </section>
          <CourseFilters categories={categories} category={category} search={search} onCategory={props.onCategory} onSearch={props.onSearch} />
          <CourseGrid courses={catalogCourses} onOpen={props.onOpen} emptyTitle="暂时没有找到课程" emptyCopy="试试调整筛选条件，或搜索其他关键词。" />
        </>
      )}

      {view === 'learning' && (
        <>
          <section className="section-heading learning-heading">
            <div><div className="section-kicker">YOUR LEARNING JOURNEY</div><h2>我的学习<span className="title-dot">.</span></h2><p>每个目标都从下一步开始，继续保持。</p></div>
            <button className="button button-primary" onClick={() => props.onView('catalog')}><Compass size={16} /> 探索课程</button>
          </section>
          <div className="my-learning-summary"><span><strong>{enrollments.length}</strong> 门已报名</span><span className="summary-separator" /><span><strong>{inProgressCount}</strong> 门进行中</span><span className="summary-separator" /><span><strong>{completedCount}</strong> 门已完成</span></div>
          <div className="search-row learning-search"><label className="search-box"><Search size={17} /><input placeholder="搜索我的课程…" value={search} onChange={(event) => props.onSearch(event.target.value)} /></label></div>
          {enrolledCourses.length ? (
            <div className="learning-list">
              {shownLearningCourses.map(({ course, enrollment }) => (
                <button className="learning-row" key={enrollment.id} onClick={() => props.onOpen(course)}>
                  <CourseArtwork course={course} compact />
                  <span className="learning-row-copy"><strong>{course.title}</strong><span>{course.category} <i /> {course.durationLabel}</span></span>
                  <StatusBadge status={enrollment.status} />
                  <span className="learning-date">报名于 {formatDate(enrollment.enrolledAt)}</span>
                  <ChevronRight className="row-chevron" size={17} />
                </button>
              ))}
            </div>
          ) : <EmptyState title="还没有报名课程" copy="去课程广场发现感兴趣的内容吧。" action="浏览课程" onAction={() => props.onView('catalog')} />}
        </>
      )}
    </>
  );
}

function MetricCard({ label, value, unit, icon, tone, note }: { label: string; value: number; unit: string; icon: React.ReactNode; tone: string; note: string }) {
  return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><span className="metric-label">{label}</span><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-note"><span>{note}</span><ArrowUpRight size={14} /></div></div>;
}

function CourseFilters({ categories, category, search, onCategory, onSearch }: {
  categories: string[];
  category: string;
  search: string;
  onCategory: (value: string) => void;
  onSearch: (value: string) => void;
}) {
  return <div className="filter-row">
    <div className="category-filters">{categories.map((item) => <button key={item} className={category === item ? 'filter-chip active' : 'filter-chip'} onClick={() => onCategory(item)}>{item}</button>)}</div>
    <label className="search-box"><Search size={16} /><input placeholder="搜索课程…" value={search} onChange={(event) => onSearch(event.target.value)} /><kbd>⌘ K</kbd></label>
  </div>;
}

function CourseGrid({ courses, onOpen, emptyTitle, emptyCopy }: { courses: Course[]; onOpen: (course: Course) => void; emptyTitle: string; emptyCopy: string }) {
  if (!courses.length) return <EmptyState title={emptyTitle} copy={emptyCopy} />;
  return <div className="course-grid">{courses.map((course) => <CourseCard key={course.slug} course={course} onOpen={() => onOpen(course)} />)}</div>;
}

function CourseArtwork({ course, compact = false }: { course: Course; compact?: boolean }) {
  const accent = course.category.includes('Excel') ? 'art-coral'
    : course.category.includes('Python') ? 'art-blue'
      : course.category.includes('数据库') || course.category.includes('编程') ? 'art-green'
        : course.category.includes('Office') ? 'art-lilac' : 'art-sand';
  return <div className={`course-art ${accent} ${compact ? 'compact' : ''}`}>
    <div className="art-shape shape-large" /><div className="art-shape shape-small" />
    <div className="art-label">{course.category.toUpperCase()}</div>
    <div className="art-icon"><CategoryIcon category={course.category} size={compact ? 20 : 26} /></div>
    {!compact && <div className="art-bottom-line"><span /> <span /> <span /></div>}
    {compact && <span className="art-monogram">{course.title.slice(0, 1)}</span>}
  </div>;
}

function CourseCard({ course, onOpen }: { course: Course; onOpen: () => void }) {
  return <article className={`course-card ${course.archived ? 'is-archived' : ''}`} onClick={onOpen} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') onOpen(); }}>
    <CourseArtwork course={course} />
    <div className="course-card-body">
      <div className="course-meta"><span className="category-label">{course.category}</span><span className="meta-dot" /> <span>{course.durationLabel}</span></div>
      <h3>{course.title}</h3>
      <p>{course.summary}</p>
      <div className="course-card-footer"><div className="instructor"><span className="instructor-avatar">{initials(course.instructors)}</span><span>{course.instructors}</span></div><span className="card-arrow"><ArrowUpRight size={17} /></span></div>
    </div>
    {course.archived && <span className="archived-label">已下架</span>}
  </article>;
}

function EmptyState({ title, copy, action, onAction }: { title: string; copy: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><BookOpen size={23} /></div><strong>{title}</strong><p>{copy}</p>{action && onAction && <button className="button button-outline" onClick={onAction}>{action} <ArrowRight size={15} /></button>}</div>;
}

function AdminOverview({ courses, total, onViewCourses, onOpen }: {
  courses: Course[];
  total: { enrolled: number; completed: number; activeCourses: number };
  onViewCourses: () => void;
  onOpen: (course: Course) => void;
}) {
  const recent = [...courses].sort((a, b) => b.enrollmentCount - a.enrollmentCount).slice(0, 5);
  const completionRate = total.enrolled ? Math.round(total.completed / total.enrolled * 100) : 0;
  const maxEnrollment = Math.max(...courses.map((course) => course.enrollmentCount), 1);
  return <>
    <section className="admin-welcome">
      <div><div className="eyebrow"><span className="eyebrow-line" /> LEARNING OPERATIONS</div><h1>学习运营总览<span className="title-dot">.</span></h1><p>你好，培训负责人。这里是团队学习的最新动态。</p></div>
      <div className="admin-date"><div className="date-icon"><Clock3 size={17} /></div><span>数据实时更新</span><i /></div>
    </section>
    <section className="metric-grid admin-metrics">
      <MetricCard label="课程总数" value={total.activeCourses} unit="门" icon={<BookOpen size={18} />} tone="lavender" note="当前开放报名" />
      <MetricCard label="累计报名" value={total.enrolled} unit="人次" icon={<Users size={18} />} tone="peach" note="覆盖全部课程" />
      <MetricCard label="已完成学习" value={total.completed} unit="人次" icon={<CircleCheck size={18} />} tone="mint" note="学习任务达成" />
      <div className="metric-card rate-card"><div className="metric-icon tone-blue"><Award size={18} /></div><span className="metric-label">整体完成率</span><div className="metric-value">{completionRate}<small>%</small></div><div className="rate-track"><span style={{ width: `${completionRate}%` }} /></div><div className="metric-note"><span>已完成 / 总报名</span><ArrowUpRight size={14} /></div></div>
    </section>
    <div className="admin-panels">
      <section className="panel enrollment-panel">
        <div className="panel-heading"><div><div className="section-kicker">COURSE PERFORMANCE</div><h2>课程报名概况</h2></div><button className="text-button" onClick={onViewCourses}>全部课程 <ArrowRight size={14} /></button></div>
        {recent.length ? <div className="performance-list">{recent.map((course, index) => <button key={course.slug} className="performance-row" onClick={() => onOpen(course)}>
          <span className={`performance-index index-${index + 1}`}>0{index + 1}</span><span className="performance-copy"><strong>{course.title}</strong><span>{course.category}</span></span>
          <span className="bar-cell"><span className="bar-track"><i style={{ width: `${Math.max(8, course.enrollmentCount / maxEnrollment * 100)}%` }} /></span><small>{course.enrollmentCount} 人报名</small></span><ChevronRight size={16} className="row-chevron" />
        </button>)}</div> : <EmptyState title="还没有课程数据" copy="创建或导入课程后，这里会展示报名情况。" action="管理课程" onAction={onViewCourses} />}
      </section>
      <section className="panel completion-panel">
        <div className="panel-heading"><div><div className="section-kicker">LEARNING PROGRESS</div><h2>学习完成情况</h2></div><span className="panel-icon"><Award size={17} /></span></div>
        <div className="completion-visual"><div className="donut" style={{ '--percent': `${completionRate}%` } as React.CSSProperties}><div><strong>{completionRate}<small>%</small></strong><span>完成率</span></div></div></div>
        <div className="completion-legend"><div><span className="legend-dot done" /><span>已完成</span><strong>{total.completed}</strong></div><div><span className="legend-dot ongoing" /><span>进行中</span><strong>{courses.reduce((sum, course) => sum + course.inProgressCount, 0)}</strong></div><div><span className="legend-dot pending" /><span>未开始</span><strong>{total.enrolled - total.completed - courses.reduce((sum, course) => sum + course.inProgressCount, 0)}</strong></div></div>
      </section>
    </div>
    <section className="insight-strip"><div className="insight-mark"><Sparkles size={19} /></div><div><strong>小提示</strong><span>关注“未开始”的报名记录，适时提醒同事开启学习旅程。</span></div><ArrowDownRight size={18} /></section>
  </>;
}

function AdminManage({ courses, search, onSearch, onCreate, onEdit, onOpen, onArchive }: {
  courses: Course[];
  search: string;
  onSearch: (value: string) => void;
  onCreate: () => void;
  onEdit: (course: Course) => void;
  onOpen: (course: Course) => void;
  onArchive: (course: Course) => void;
}) {
  return <>
    <section className="section-heading manage-heading"><div><div className="section-kicker">COURSE LIBRARY</div><h1>课程管理<span className="title-dot">.</span></h1><p>维护课程内容、报名名单与学习状态。</p></div><button className="button button-primary" onClick={onCreate}><Plus size={17} /> 新建课程</button></section>
    <div className="manage-toolbar"><span className="manage-count"><strong>{courses.length}</strong> 门课程</span><label className="search-box"><Search size={16} /><input placeholder="搜索课程名称或分类…" value={search} onChange={(event) => onSearch(event.target.value)} /></label><span className="sort-label">按课程名称排序</span></div>
    <div className="manage-table-wrap"><table className="manage-table"><thead><tr><th>课程</th><th>报名人数</th><th>完成情况</th><th>课程状态</th><th><span className="sr-only">操作</span></th></tr></thead><tbody>
      {courses.map((course) => <tr key={course.slug}>
        <td><button className="table-course" onClick={() => onOpen(course)}><CourseArtwork course={course} compact /><span><strong>{course.title}</strong><small>{course.category} <i /> {course.durationLabel}</small></span></button></td>
        <td><span className="table-number">{course.enrollmentCount}</span><small className="table-sub">人已报名</small></td>
        <td><span className="table-progress"><span className="mini-track"><i style={{ width: `${course.enrollmentCount ? course.completedCount / course.enrollmentCount * 100 : 0}%` }} /></span><strong>{course.completedCount}</strong><small> / {course.enrollmentCount}</small></span></td>
        <td><span className={`course-status ${course.archived ? 'inactive' : ''}`}><i />{course.archived ? '已下架' : '报名中'}</span></td>
        <td><div className="table-actions"><button title="查看报名名单" onClick={() => onOpen(course)}><Users size={16} /></button><button title="编辑课程" onClick={() => onEdit(course)}><Settings2 size={16} /></button><button title={course.archived ? '重新上架' : '下架课程'} onClick={() => onArchive(course)}><ChevronDown size={16} /></button></div></td>
      </tr>)}
      {!courses.length && <tr><td colSpan={5}><EmptyState title="没有找到课程" copy="试试其他关键词，或创建一门新课程。" action="新建课程" onAction={onCreate} /></td></tr>}
    </tbody></table></div>
    <div className="table-footnote"><span><i />数据基于当前报名记录实时汇总</span><span>共 {courses.length} 门课程</span></div>
  </>;
}

function CourseDialog(props: {
  course: Course;
  busy: boolean;
  role: Role;
  employee: Employee;
  enrollments: Enrollment[];
  currentEnrollment?: Enrollment;
  adminEmployee: string;
  onAdminEmployee: (value: string) => void;
  onClose: () => void;
  onEnroll: () => void;
  onStatus: (enrollment: Enrollment, status: LearningStatus) => void;
  onRemove: (enrollment: Enrollment) => void;
  onManualEnroll: (employeeId: string) => void;
}) {
  const { course, busy, role, employee, enrollments, currentEnrollment } = props;
  const lessonCount = course.chapters?.reduce((sum, chapter) => sum + chapter.lessons.length, 0) ?? 0;
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose(); }}>
    <section className={`dialog course-dialog ${role === 'admin' ? 'wide-dialog' : ''}`} role="dialog" aria-modal="true" aria-labelledby="course-dialog-title">
      <button className="dialog-close" aria-label="关闭" onClick={props.onClose}><X size={19} /></button>
      <CourseArtwork course={course} />
      <div className="dialog-content">
        <div className="course-meta"><span className="category-label">{course.category}</span><span className="meta-dot" /><span>{course.durationLabel}</span><span className="meta-dot" /><span>{course.releaseLabel}</span></div>
        <h2 id="course-dialog-title">{course.title}</h2><p className="dialog-summary">{course.summary}</p>
        <div className="dialog-facts"><span><span className="instructor-avatar">{initials(course.instructors)}</span>{course.instructors}</span><span><BookOpen size={16} /> {lessonCount} 节课时</span><span><Users size={16} /> {course.enrollmentCount} 人报名</span></div>
        {role === 'employee' ? (
          <div className="employee-course-action">{currentEnrollment ? <div className="already-enrolled"><StatusBadge status={currentEnrollment.status} /><span>你已于 {formatDate(currentEnrollment.enrolledAt)} 报名</span></div> : course.archived ? <p className="muted-copy">这门课程目前已下架，暂不可报名。</p> : <button className="button button-primary full-button" onClick={props.onEnroll}><Check size={17} /> 报名这门课程 <ArrowRight size={16} /></button>}</div>
        ) : <AdminRoster course={course} busy={busy} enrollments={enrollments} adminEmployee={props.adminEmployee} onAdminEmployee={props.onAdminEmployee} onStatus={props.onStatus} onRemove={props.onRemove} onManualEnroll={props.onManualEnroll} />}
        <div className="chapter-section"><div className="chapter-title"><strong>课程内容</strong><span>{course.chapters?.length ?? 0} 个章节 · {lessonCount} 节课时</span></div>
          {busy ? <div className="dialog-loading"><LoaderCircle className="spin" size={18} />正在读取课程内容…</div> : course.chapters?.length ? <div className="chapter-list">{course.chapters.map((chapter) => <details key={chapter.id} className="chapter-item"><summary><span className="chapter-number">{String(chapter.order).padStart(2, '0')}</span><strong>{chapter.title}</strong><span>{chapter.lessons.length} 节</span><ChevronDown size={15} /></summary><div className="lesson-list">{chapter.lessons.map((lesson) => <div key={lesson.id}><span>{lesson.title}</span><small>{lesson.duration || '—'}</small></div>)}</div></details>)}</div> : <p className="muted-copy">暂无章节信息。</p>}
        </div>
        {course.sourceUrl && <a className="source-link" href={course.sourceUrl} target="_blank" rel="noreferrer">查看课程来源 <ArrowUpRight size={14} /></a>}
      </div>
    </section>
  </div>;
}

function AdminRoster(props: {
  course: Course;
  busy: boolean;
  enrollments: Enrollment[];
  adminEmployee: string;
  onAdminEmployee: (value: string) => void;
  onStatus: (enrollment: Enrollment, status: LearningStatus) => void;
  onRemove: (enrollment: Enrollment) => void;
  onManualEnroll: (employeeId: string) => void;
}) {
  const availablePeople = demoEmployees.filter((person) => !props.enrollments.some((item) => item.employeeId === person.id));
  const selectedEmployeeId = availablePeople.some((item) => item.id === props.adminEmployee)
    ? props.adminEmployee
    : availablePeople[0]?.id ?? '';
  return <section className="roster-section"><div className="roster-heading"><div><strong>报名名单</strong><span>{props.enrollments.length} 位学员</span></div><div className="add-roster"><select value={selectedEmployeeId} onChange={(event) => props.onAdminEmployee(event.target.value)} disabled={!availablePeople.length}><option value="" disabled>选择员工</option>{availablePeople.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.department}</option>)}</select><button className="button button-small" disabled={!availablePeople.length} onClick={() => props.onManualEnroll(selectedEmployeeId)}><Plus size={14} /> 添加</button></div></div>
    {props.busy ? <div className="dialog-loading"><LoaderCircle className="spin" size={18} />正在读取报名名单…</div> : props.enrollments.length ? <div className="roster-list">{props.enrollments.map((enrollment) => <div className="roster-row" key={enrollment.id}><div className="avatar avatar-small avatar-soft">{initials(enrollment.employeeName)}</div><div className="roster-person"><strong>{enrollment.employeeName}</strong><span>报名于 {formatDate(enrollment.enrolledAt)}</span></div><select className={`status-select status-${enrollment.status.toLowerCase()}`} value={enrollment.status} onChange={(event) => props.onStatus(enrollment, event.target.value as LearningStatus)} aria-label={`更新${enrollment.employeeName}的学习状态`}>{learningStatuses.map((status) => <option key={status} value={status}>{statusNames[status]}</option>)}</select><button className="remove-enrollment" title="移除报名" onClick={() => props.onRemove(enrollment)}><X size={15} /></button></div>)}</div> : <div className="roster-empty">还没有学员报名这门课程。</div>}
  </section>;
}

function CourseEditor({ course, onClose, onSave }: { course: Course | null; onClose: () => void; onSave: (event: FormEvent<HTMLFormElement>) => void }) {
  const value = course ?? initialCourseForm;
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="dialog editor-dialog" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <div className="editor-header"><div><div className="section-kicker">{course ? 'EDIT COURSE' : 'NEW COURSE'}</div><h2 id="editor-title">{course ? '编辑课程' : '创建新课程'}</h2><p>课程将显示在员工课程广场中。</p></div><button className="dialog-close" aria-label="关闭" onClick={onClose}><X size={19} /></button></div>
      <form className="course-form" onSubmit={onSave}>
        <label>课程名称 <span>*</span><input name="title" required maxLength={160} defaultValue={value.title} placeholder="例如：Excel 数据分析入门" /></label>
        <div className="form-pair"><label>课程分类 <span>*</span><input name="category" required defaultValue={value.category} placeholder="例如：数据分析" /></label><label>讲师 <span>*</span><input name="instructors" required defaultValue={value.instructors} placeholder="讲师姓名" /></label></div>
        <div className="form-pair"><label>课程时长 <span>*</span><input name="durationLabel" required defaultValue={value.durationLabel} placeholder="例如：45 分钟" /></label><label>发布日期 <span>*</span><input name="releaseLabel" required defaultValue={value.releaseLabel} placeholder="YYYY-MM" /></label></div>
        <label>课程简介 <span>*</span><textarea name="summary" required rows={4} maxLength={2000} defaultValue={value.summary} placeholder="简单介绍课程内容和适合人群…" /></label>
        <label>课程来源链接<input name="sourceUrl" type="url" defaultValue={value.sourceUrl} placeholder="https://" /></label>
        <div className="form-actions"><button type="button" className="button button-outline" onClick={onClose}>取消</button><button className="button button-primary" type="submit"><Check size={16} />{course ? '保存修改' : '创建课程'}</button></div>
      </form>
    </section>
  </div>;
}

export default App;
