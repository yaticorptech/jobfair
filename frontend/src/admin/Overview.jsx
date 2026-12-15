import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, ChevronRight, ClipboardList, Download, FileDown, Star, Trophy, TriangleAlert, Users } from 'lucide-react';
import { STATUS, api, download, fmtTime, useInfo } from '../lib.jsx';
import { ChartCard, Combo, Donut, LineChart, Ring, VBars } from './charts.jsx';
import { Button, Card, ErrorNote, Modal, Notice, PageLoader, Pager, Spinner, rangeLabel, usePaging, useToast } from '../ui.jsx';
import { CandidateModal } from './Candidates.jsx';
import { PageTitle, Table, Td } from './shared.jsx';

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = (d) => `${+d.slice(8, 10)} ${MONTH[+d.slice(5, 7) - 1]}`;
const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

// Everything below the number tiles: who registered, who applied, how interviews are going.
// Pies for shares of a whole, columns for counts, areas for change over time, a combo where
// two measures share a scale.
function Charts({ c, t, companies }) {
  const cand = c.candidates;
  const notApplied = cand.total - cand.applied;
  // The job fair is one day, so the time charts go hour by hour through the fair day: the fair
  // hours (8am to 3pm) at least, stretched to any hour that had activity.
  const regsHour = c.registrations_today_by_hour || [];
  const appsHour = c.applications_today_by_hour || [];
  const busy = regsHour.map((v, h) => (v || appsHour[h] ? h : -1)).filter((h) => h >= 0);
  const first = Math.min(8, ...busy);
  const last = Math.max(15, ...busy);
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const hourPoint = (h, a, b) => ({ key: h, label: hourLabel(h), long: `${hourLabel(h)} – ${hourLabel((h + 1) % 24)}`, a, b });
  const perHour = hours.map((h) => hourPoint(h, regsHour[h] || 0, appsHour[h] || 0));
  const fairDay = c.chart_day || c.today;
  const dayName = `${dayLabel(fairDay)}${fairDay === c.today ? ' (today)' : ''}`;

  // Running totals through the fair day, starting from everything that came in before it.
  let runA = c.before_chart_day?.registrations ?? 0;
  let runB = c.before_chart_day?.applications ?? 0;
  const growth = perHour.map((p) => {
    runA += p.a;
    runB += p.b;
    return { ...p, a: runA, b: runB };
  });

  const pipeline = ['applied', 'interviewed', 'shortlisted', 'selected', 'rejected'].map((k) => ({
    label: k === 'applied' ? 'Waiting for interview' : STATUS[k].label,
    value: t[k] || 0,
  }));
  const topCompanies = companies
    .filter((x) => x.applicants > 0)
    .slice(0, 8)
    .map((x) => ({ label: x.name, value: x.applicants }));

  const rate = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '0%');

  return (
    <section className="mt-6 space-y-4 print:mt-4 print:space-y-3" aria-label="Charts">
      {/* The fair day itself: what is coming in, hour by hour, next to who the candidates are */}
      <div className="grid gap-4 lg:grid-cols-3 print:grid-cols-3 print:gap-3">
        <ChartCard
          className="lg:col-span-2 print:col-span-2"
          title="Fair day activity"
          sub={`${dayName} · hour by hour · registrations as columns, applications as a line`}
          action={
            <span className="hidden shrink-0 items-center gap-3 sm:flex print:flex">
              <Figure label="Registered" value={perHour.reduce((n, p) => n + p.a, 0)} />
              <Figure label="Applied" value={perHour.reduce((n, p) => n + p.b, 0)} />
            </span>
          }
        >
          <Combo points={perHour} names={['Registrations', 'Applications']} empty={`Activity on ${dayLabel(fairDay)} shows here, hour by hour, from 8am`} />
        </ChartCard>

        <ChartCard title="Candidates at a glance" sub={`${cand.total.toLocaleString('en-IN')} registered`}>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-blue-50 p-3.5">
              <p className="text-2xl font-extrabold tabular-nums text-blue-800">{cand.applied.toLocaleString('en-IN')}</p>
              <p className="text-xs font-bold text-blue-900/70">Applied to a company</p>
            </div>
            <div className="rounded-2xl bg-amber-50 p-3.5">
              <p className="text-2xl font-extrabold tabular-nums text-amber-800">{notApplied.toLocaleString('en-IN')}</p>
              <p className="text-xs font-bold text-amber-900/70">Registered, not applied</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5">
            <Ring label="Have applied" value={cand.applied} total={cand.total} />
            <Ring label="Freshers" value={cand.freshers} total={cand.total} color="#e8650a" />
          </div>
        </ChartCard>
      </div>

      {/* How it is adding up, and where the interviews stand */}
      <div className="grid gap-4 lg:grid-cols-3 print:grid-cols-3 print:gap-3">
        <ChartCard
          className="lg:col-span-2 print:col-span-2"
          title="Growth through the day"
          sub={`Running totals, starting from ${(c.before_chart_day?.registrations ?? 0).toLocaleString('en-IN')} candidates and ${(c.before_chart_day?.applications ?? 0).toLocaleString('en-IN')} applications before ${dayLabel(fairDay)}`}
        >
          <LineChart area points={growth} names={['Candidates', 'Applications']} empty="Nothing yet" />
        </ChartCard>
        <ChartCard title="Interview progress" sub={`${t.applications.toLocaleString('en-IN')} applications · ${rate(t.applications - t.applied, t.applications)} interviewed`}>
          <Donut items={pipeline} empty="No applications yet" center="Applications" />
        </ChartCard>
      </div>

      <SectionLabel>Who the candidates are</SectionLabel>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-3 print:gap-3">
        <ChartCard title="Gender">
          <Donut items={c.gender} empty="No candidates yet" center="Candidates" />
        </ChartCard>
        <ChartCard title="Qualification" sub="Highest qualification">
          <Donut items={c.qualification} empty="No candidates yet" center="Candidates" />
        </ChartCard>
        <ChartCard title="Where candidates are from" sub="Top towns and cities" className="md:col-span-2 xl:col-span-1 print:col-span-1">
          <Donut items={c.city} empty="No candidates yet" center="Candidates" />
        </ChartCard>
        <ChartCard title="Age group">
          <VBars items={c.age} total={cand.total} empty="No candidates yet" />
        </ChartCard>
        <ChartCard title="Year of passing">
          <VBars items={c.passing_year || []} total={cand.total} empty="No candidates yet" />
        </ChartCard>
        <ChartCard title="Work experience" className="md:col-span-2 xl:col-span-1 print:col-span-1">
          <VBars items={c.experience || []} total={cand.total} empty="No candidates yet" />
        </ChartCard>
      </div>

      {/* Left out of the PDF report */}
      <div className="space-y-4 print:hidden">
        <SectionLabel>AI Knowledge</SectionLabel>
        <AiCourse ai={cand.ai} total={cand.total} />
      </div>

      <SectionLabel>Companies</SectionLabel>
      <div className="grid gap-4 lg:grid-cols-3 print:grid-cols-3 print:gap-3">
        <ChartCard title="Most applied companies" sub="Top 8 by applications" className="lg:col-span-2 print:col-span-2">
          <VBars items={topCompanies} total={t.applications} empty="No applications yet" />
        </ChartCard>
        <ChartCard title="Companies" sub={`${c.companies.total.toLocaleString('en-IN')} registered`}>
          <div className="grid grid-cols-3 gap-2">
            <Ring label="Listed" value={c.companies.listed} total={c.companies.total} />
            <Ring label="Have a desk" value={c.companies.with_desk} total={c.companies.total} color="#e8650a" />
            <Ring label="Got applications" value={c.companies.with_applicants} total={c.companies.total} color="#008a17" />
          </div>
          {c.industry.length > 0 && (
            <>
              <p className="mb-3 mt-6 text-xs font-bold uppercase tracking-wider text-slate-400">By industry</p>
              <Donut items={c.industry} center="Companies" />
            </>
          )}
        </ChartCard>
      </div>
    </section>
  );
}

// The two AI Course questions on the last step of registration: does the candidate know AI, and if
// not, would they study the Government Certified AI Course. The interested list downloads as Excel.
function AiCourse({ ai, total }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const a = ai || { knows: 0, interested: 0, not_interested: 0, not_asked: 0 };
  const [group, setGroup] = useState(null); // the chart slice whose students are listed
  const items = [
    { key: 'interested', label: 'Interested to study', value: a.interested },
    { key: 'not_interested', label: 'Not interested', value: a.not_interested },
    { key: 'knows', label: 'Already know AI', value: a.knows },
    { key: 'not_asked', label: 'Not asked (registered earlier)', value: a.not_asked },
  ];

  async function exportList() {
    setBusy(true);
    try {
      await download('/admin/export/ai-course', 'ai-course-interested.xlsx');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <ChartCard title="AI Knowledge interest" sub="Answers to the last registration question. Click a group to see its students." className="lg:col-span-2">
        <Donut items={items} empty="No candidates yet" center="Candidates" onSelect={setGroup} />
      </ChartCard>
      {group && <StudentList group={group} onClose={() => setGroup(null)} />}
      <ChartCard title="AI Knowledge" sub="Click a group to see its students">
        <ul className="space-y-2">
          {[
            { ...items[0], tone: 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100' },
            { ...items[1], tone: 'bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100' },
            ...(a.knows ? [{ ...items[2], tone: 'bg-violet-50 text-violet-800 ring-violet-200 hover:bg-violet-100' }] : []),
            ...(a.not_asked ? [{ ...items[3], label: 'Not asked', tone: 'bg-slate-50 text-slate-700 ring-slate-200 hover:bg-slate-100' }] : []),
          ].map((g) => (
            <li key={g.key}>
              <button
                type="button"
                onClick={() => setGroup(items.find((x) => x.key === g.key))}
                className={`group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-left ring-1 ring-inset outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-600 ${g.tone}`}
              >
                <span className="min-w-0 flex-1 truncate font-bold">{g.label}</span>
                <span className="text-2xl font-extrabold tabular-nums">{g.value.toLocaleString('en-IN')}</span>
                <ChevronRight className="size-4 shrink-0 opacity-50 transition group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <Button variant="secondary" className="mt-5 w-full" onClick={exportList} loading={busy} disabled={a.interested === 0}>
          {!busy && <Download className="size-4" aria-hidden="true" />} Download interested list
        </Button>
      </ChartCard>
    </div>
  );
}

// The students in one group of a chart, 20 at a time. Clicking one opens their full details.
function StudentList({ group, onClose }) {
  const PAGE = 20;
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();

  async function exportGroup() {
    setExporting(true);
    try {
      await download(`/admin/export/candidates?ai=${group.key}`, `ai-knowledge-${group.key.replace('_', '-')}.xlsx`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setExporting(false);
    }
  }

  const load = useCallback(() => {
    setError('');
    return api(`/admin/candidates?ai=${group.key}&limit=${PAGE}&offset=${(page - 1) * PAGE}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [group.key, page]);

  useEffect(() => {
    load();
  }, [load]);

  // The details open in place of the list, and closing them comes back to the list.
  if (openId) return <CandidateModal id={openId} onClose={() => setOpenId(null)} onChanged={load} />;

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;
  return (
    <Modal open wide title={`${group.label} · ${(data?.total ?? group.value).toLocaleString('en-IN')}`} onClose={onClose}>
      {error ? (
        <ErrorNote message={error} onRetry={load} />
      ) : !data ? (
        <div className="grid place-items-center py-10">
          <Spinner />
        </div>
      ) : data.rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No students in this group.</p>
      ) : (
        <>
          <div className="mb-3 flex justify-end">
            <Button variant="secondary" size="sm" onClick={exportGroup} loading={exporting}>
              {!exporting && <Download className="size-4" aria-hidden="true" />} Download Excel
            </Button>
          </div>
          <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
            {data.rows.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(c.id)}
                  className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-blue-50/60 focus-visible:bg-blue-50 first:rounded-t-2xl last:rounded-b-2xl"
                >
                  <span className="w-16 shrink-0 text-xs font-bold text-blue-700">{c.reg_no}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-slate-900">{c.full_name}</span>
                    <span className="block truncate text-xs text-slate-500">{[c.qualification, c.city].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="hidden shrink-0 text-sm tabular-nums text-slate-600 sm:block">{c.mobile}</span>
                  <ChevronRight className="size-4 shrink-0 text-slate-300" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <Pager className="mt-4" page={page} pages={pages} onChange={setPage} label={rangeLabel((page - 1) * PAGE, Math.min(page * PAGE, data.total), data.total, 'Students')} />
        </>
      )}
    </Modal>
  );
}

// Every company on paper, as a plain table (the screen table is paged and can stack on phones).
function PrintCompanies({ companies }) {
  if (!companies.length) return null;
  const cols = [
    ['Desk', 'room_no'],
    ['Applied', 'applicants'],
    ['Waiting', 'waiting'],
    ['Interviewed', 'interviewed'],
    ['Shortlisted', 'shortlisted'],
    ['Selected', 'selected'],
  ];
  return (
    <section className="mt-4 hidden print:block">
      <SectionLabel>Applications by company</SectionLabel>
      <table className="mt-2 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b-2 border-slate-300 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
            <th className="w-8 py-2 pr-2">#</th>
            <th className="py-2 pr-2">Company</th>
            {cols.map(([h]) => (
              <th key={h} className="py-2 pl-2 text-right">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {companies.map((c, i) => (
            <tr key={c.id} className="break-inside-avoid border-b border-slate-100 even:bg-slate-50">
              <td className="py-1.5 pr-2 tabular-nums text-slate-400">{i + 1}</td>
              <td className="py-1.5 pr-2 font-bold text-slate-900">{c.name}</td>
              {cols.map(([h, k]) => (
                <td key={h} className={`py-1.5 pl-2 text-right tabular-nums ${k === 'selected' ? 'font-bold text-emerald-700' : k === 'applicants' ? 'font-bold' : 'text-slate-700'}`}>
                  {c[k] || (k === 'room_no' ? '—' : 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function SectionLabel({ children }) {
  return <h2 className="pt-4 text-xs font-extrabold uppercase tracking-widest text-slate-400 print:break-after-avoid print:pt-2">{children}</h2>;
}

// A small figure in a chart card's corner.
function Figure({ label, value }) {
  return (
    <span className="text-right">
      <span className="block text-lg font-extrabold leading-none tabular-nums text-slate-900">{value.toLocaleString('en-IN')}</span>
      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
    </span>
  );
}

// A number tile: the icon and what it counts on top, the number, then one line of detail. Every tile
// has the same rows, so a row of tiles lines up whatever the numbers are.
function Tile({ icon: Icon, tone, value, label, sub, to }) {
  return (
    <Link
      to={to}
      aria-label={`${label}: ${value.toLocaleString('en-IN')}. ${sub}. Open ${label.toLowerCase()}`}
      className="group flex h-full flex-col rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-900/5 outline-none transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-slate-900/10 focus-visible:ring-2 focus-visible:ring-blue-600 active:translate-y-0 sm:p-5"
    >
      <div className="flex items-center gap-2.5">
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-slate-600">{label}</p>
        <ArrowUpRight className="size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-600 group-focus-visible:text-slate-600" aria-hidden="true" />
      </div>
      <p className="mt-4 text-[34px] font-extrabold leading-none tracking-tight tabular-nums text-slate-900">{value.toLocaleString('en-IN')}</p>
      <p className="mt-2 min-h-8 text-xs leading-snug text-slate-500">{sub}</p>
    </Link>
  );
}

export default function Overview() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const { info } = useInfo();
  const paging = usePaging(data?.companies.length ?? 0, 10, '', { scroll: false });

  const load = useCallback(
    () =>
      api('/admin/overview')
        .then((d) => {
          setData(d);
          setError('');
        })
        .catch((err) => setError(err.message)),
    [],
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 30000);
    return () => clearInterval(timer);
  }, [load]);

  async function clearDemo() {
    setClearing(true);
    try {
      await api('/admin/demo/clear', { method: 'POST' });
      toast('Sample data cleared');
      setConfirmClear(false);
      await load();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setClearing(false);
    }
  }

  // The PDF is the browser's "Save as PDF": fresh numbers first, then the page is printed on A4
  // landscape so the charts keep the desktop layout. The title becomes the PDF's file name.
  async function downloadPdf() {
    setPrinting(true);
    await load();
    const title = document.title;
    const page = document.createElement('style');
    page.textContent = '@page { size: A4 landscape; margin: 10mm; } @media print { main { zoom: 0.74; } }';
    document.head.appendChild(page);
    document.title = `${info.fair_name || 'Job fair'} - Overview - ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    const done = () => {
      document.title = title;
      page.remove();
      setPrinting(false);
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    // Let the fresh numbers render before the print dialog opens.
    setTimeout(() => window.print(), 300);
  }

  if (!data) return error ? <ErrorNote message={error} onRetry={load} /> : <PageLoader />;
  const t = data.totals;
  const pctOf = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  const interviewed = t.applications - t.applied;

  return (
    <>
      <div className="print:hidden">
        <PageTitle title="Overview" sub="Live numbers for the fair, refreshed every 30 seconds.">
          <Button variant="secondary" onClick={downloadPdf} loading={printing}>
            {!printing && <FileDown className="size-4" aria-hidden="true" />} Download PDF
          </Button>
          <span className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-slate-600 ring-1 ring-inset ring-slate-200">
            <span className="relative flex size-2.5" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
            </span>
            Live
          </span>
        </PageTitle>
      </div>

      {/* The heading of the PDF report */}
      <header className="mb-4 hidden items-end justify-between gap-4 border-b border-slate-200 pb-3 print:flex">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-blue-700">{info.fair_name || 'Job fair'}</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Overview report</h1>
        </div>
        <p className="text-right text-xs text-slate-500">
          Generated {new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
        </p>
      </header>

      {data.demo_data && (
        <Notice icon={TriangleAlert} className="mb-5 print:hidden">
          <p>Sample companies and candidates are loaded so you can try the screens. Clear them before sharing the link with real candidates.</p>
          <Button variant="secondary" size="sm" className="mt-3 text-rose-700" onClick={() => setConfirmClear(true)}>
            Clear sample data
          </Button>
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 print:grid-cols-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1 print:break-inside-avoid">
        <Tile icon={Users} tone="bg-blue-100 text-blue-700" value={t.candidates} label="Candidates" to="/admin/candidates" sub={`${t.applied_candidates.toLocaleString('en-IN')} have applied`} />
        <Tile icon={Building2} tone="bg-cyan-100 text-cyan-800" value={t.companies} label="Companies" to="/admin/companies" sub={t.empty_desks > 0 ? `${t.empty_desks.toLocaleString('en-IN')} desk QR ${t.empty_desks === 1 ? 'code' : 'codes'} not activated` : 'Every desk QR code is activated'} />
        <Tile icon={ClipboardList} tone="bg-violet-100 text-violet-800" value={t.applications} label="Applications" to="/admin/applications" sub={`${t.applied.toLocaleString('en-IN')} waiting for interview`} />
        <Tile icon={Star} tone="bg-amber-100 text-amber-800" value={t.shortlisted} label="Shortlisted" to="/admin/applications?status=shortlisted" sub={`${pctOf(t.shortlisted, interviewed)}% of ${interviewed.toLocaleString('en-IN')} interviewed`} />
        <Tile icon={Trophy} tone="bg-emerald-100 text-emerald-800" value={t.selected} label="Selected" to="/admin/applications?status=selected" sub={`${pctOf(t.selected, interviewed)}% of ${interviewed.toLocaleString('en-IN')} interviewed`} />
      </div>

      {data.charts && <Charts c={data.charts} t={t} companies={data.companies} />}

      <PrintCompanies companies={data.companies} />

      <div className="mt-6 grid gap-6 xl:grid-cols-3 print:hidden">
        <section className="min-w-0 xl:col-span-2">
          <h2 className="mb-3 text-lg font-extrabold text-slate-900">Applications by company</h2>
          <Table
            head={['Company', 'Desk', 'Applied', 'Waiting', 'Interviewed', 'Shortlisted', 'Selected']}
            empty={data.companies.length === 0 ? (t.empty_desks > 0 ? 'No company has registered yet.' : 'No companies yet. They appear here when they register.') : null}
          >
            {data.companies.slice(paging.start, paging.end).map((c) => (
              <tr key={c.id}>
                <Td primary className="min-w-52 font-bold text-slate-900">
                  <Link to={`/admin/applications?company=${c.id}`} className="underline-offset-4 hover:text-blue-700 hover:underline">
                    {c.name}
                  </Link>
                  {!c.active && <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">Hidden</span>}
                </Td>
                <Td label="Desk" className="font-bold text-amber-800">{c.room_no || '—'}</Td>
                <Td label="Applied" className="font-bold">{c.applicants}</Td>
                <Td label="Waiting">{c.waiting}</Td>
                <Td label="Interviewed" phoneHide>{c.interviewed}</Td>
                <Td label="Shortlisted" phoneHide>{c.shortlisted}</Td>
                <Td label="Selected" className="font-bold text-emerald-700">{c.selected}</Td>
              </tr>
            ))}
          </Table>
          <Pager className="mt-4" page={paging.page} pages={paging.pages} onChange={paging.setPage} label={rangeLabel(paging.start, paging.end, data.companies.length, 'Companies')} />
        </section>

        <section className="min-w-0">
          <h2 className="mb-3 text-lg font-extrabold text-slate-900">Latest registrations</h2>
          <Card className="divide-y divide-slate-100">
            {data.recent.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">No candidate has registered yet.</p>}
            {data.recent.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{c.full_name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {c.reg_no} · {c.qualification}
                  </p>
                </div>
                <p className="shrink-0 text-xs text-slate-500">{fmtTime(c.created_at)}</p>
              </div>
            ))}
          </Card>
        </section>
      </div>

      <Modal
        open={confirmClear}
        title="Clear all sample data?"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={clearDemo} loading={clearing}>
              Yes, clear everything
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This deletes <span className="font-bold text-slate-900">every company, candidate and application</span> currently in the system, so you can start fresh with the real list. The event details in Settings are kept.
        </p>
      </Modal>
    </>
  );
}
