import { Download, FileText, Share2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useRef, useState } from 'react';
import type { ExamAttempt, HostSettings } from '../types/exam';
import { exportMarksheetAsJpg, exportMarksheetAsPdf, exportMarksheetAsPng } from '../utils/exportMarksheet';
import { formatScoreReportDate } from '../utils/scoring';

interface ScoreReportProps {
  attempt: ExamAttempt;
  hostSettings: HostSettings;
  onClose?: () => void;
}

export function ScoreReport({ attempt, hostSettings, onClose }: ScoreReportProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [exportStatus, setExportStatus] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const issueDate = formatScoreReportDate(attempt.issueDateIso);
  const fileBaseName = `Marksheet_${attempt.examineeNumber}_${attempt.studentName.replace(/\s+/g, '_')}`;

  const resultQrPayload = JSON.stringify({
    id: attempt.id,
    no: attempt.examineeNumber,
    name: attempt.studentName,
    level: attempt.examLevel,
    score: `${attempt.totalScore}/${attempt.totalMax}`,
    result: attempt.passed ? 'PASS' : 'FAIL',
  });

  const handleExport = async (type: 'png' | 'jpg' | 'pdf', shareAfter = false) => {
    if (!sheetRef.current || busy) return;
    setBusy(true);
    setExportStatus('');
    try {
      const msg =
        type === 'png'
          ? await exportMarksheetAsPng(sheetRef.current, fileBaseName, shareAfter)
          : type === 'jpg'
            ? await exportMarksheetAsJpg(sheetRef.current, fileBaseName, shareAfter)
            : await exportMarksheetAsPdf(sheetRef.current, fileBaseName, shareAfter);
      setExportStatus(msg);
    } catch (err) {
      setExportStatus(err instanceof Error ? `Error: ${err.message}` : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const isJlpt = attempt.examFormat === 'JLPT';

  return (
    <div className="space-y-4">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleExport('jpg', false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download JPG
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleExport('png', false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download PNG
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleExport('pdf', false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-900 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            Download PDF
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleExport('png', true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>
        </div>

        <div className="flex items-center gap-2">
          {exportStatus && (
            <span
              className={`max-w-[420px] rounded-md px-2.5 py-1 text-[11px] font-medium ${
                /^Error:/i.test(exportStatus)
                  ? 'bg-red-50 text-red-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {exportStatus}
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          )}
        </div>
      </div>

      {/* Scrollable wrapper so exact 920px A4-proportioned sheet never breaks on narrow phones */}
      <div className="overflow-x-auto rounded-xl border border-slate-300 bg-slate-200/70 p-2 sm:p-4">
        <div
          ref={sheetRef}
          className="marksheet-paper mx-auto w-[920px] bg-white px-7 py-6 text-[#111827] shadow-md"
        >
          {/* TOP HEADER */}
          <div className="flex items-start justify-between gap-4 border-b border-transparent pb-3">
            {/* Left Logo + Title */}
            <div className="flex items-center gap-2.5 pt-1">
              <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[#cc0000]">
                <div className="h-5 w-5 rounded-full border-2 border-white bg-[#cc0000]" />
                <div className="absolute h-2.5 w-2.5 rounded-full bg-white" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-[22px] font-extrabold tracking-tight text-black">
                  {isJlpt ? 'JLPT' : 'NAT-TEST'}
                </span>
                <span className="font-jp text-[16px] font-bold text-black">
                  {isJlpt ? '成績表' : '成績表'}
                </span>
                <span className="text-[14px] font-bold text-black">
                  {isJlpt
                    ? 'Japanese-Language Proficiency Test Score Report'
                    : 'Japanese Language NAT-TEST Score Report'}
                </span>
              </div>
            </div>

            {/* Right Issue Date + Host Org + Hanko Seal */}
            <div className="relative flex items-start gap-3 pr-1">
              <div className="text-right text-[11px] leading-tight">
                <div className="flex items-center justify-end gap-4">
                  <div className="text-left">
                    <div className="font-jp text-[10px] text-slate-600">発行日</div>
                    <div className="text-[9px] text-slate-500">Date of Issue</div>
                  </div>
                  <div className="font-jp text-[12px] font-medium text-black">
                    {issueDate.jp} &nbsp;&nbsp; {issueDate.en}
                  </div>
                </div>

                <div className="mt-2.5 flex items-start justify-end gap-3">
                  <div className="text-left">
                    <div className="font-jp text-[10px] text-slate-600">試験実施機関</div>
                    <div className="text-[9px] text-slate-500">Host Organization</div>
                  </div>
                  <div className="text-left">
                    <div className="font-jp text-[14px] font-bold tracking-wide text-black">
                      {hostSettings.hostOrganizationJp}
                    </div>
                    <div className="text-[10px] text-slate-700">
                      {hostSettings.hostOrganizationEn}
                    </div>
                  </div>
                </div>
              </div>

              {/* Red Square Hanko Stamp */}
              <div className="mt-4 flex h-[64px] w-[64px] shrink-0 flex-wrap items-center justify-center border-[2.5px] border-[#d32f2f]/80 bg-red-50/20 p-1 text-center font-jp text-[11px] font-extrabold leading-[1.15] tracking-widest text-[#d32f2f]/85 select-none">
                <div className="grid grid-cols-3 gap-0.5">
                  {Array.from(hostSettings.sealText.slice(0, 9)).map((ch, idx) => (
                    <span key={idx}>{ch}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* CANDIDATE INFO + 3 QR CODES */}
          <div className="mt-1 flex items-start justify-between gap-4">
            {/* Left Photo + Candidate Info */}
            <div className="flex items-start gap-4">
              <div className="h-[112px] w-[92px] shrink-0 overflow-hidden border border-slate-300 bg-slate-100">
                {attempt.studentPhotoUrl ? (
                  <img
                    src={attempt.studentPhotoUrl}
                    alt={attempt.studentName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 text-slate-400">
                    <svg viewBox="0 0 64 64" className="h-14 w-14 fill-slate-300">
                      <circle cx="32" cy="22" r="12" />
                      <path d="M12 56c0-11 9-18 20-18s20 7 20 18z" />
                    </svg>
                    <span className="text-[8px] uppercase tracking-wider">Photo</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-[125px_1fr] gap-y-2 pt-0.5 text-[12px]">
                <div>
                  <div className="font-jp text-[10px] font-medium text-slate-700">試験年月</div>
                  <div className="text-[9px] text-slate-500">Test Month &amp; Year</div>
                </div>
                <div className="self-center font-jp text-[13px] font-medium text-black">
                  {attempt.testMonthYearLabel}
                </div>

                <div>
                  <div className="font-jp text-[10px] font-medium text-slate-700">級</div>
                  <div className="text-[9px] text-slate-500">Level</div>
                </div>
                <div className="self-center font-jp text-[13px] font-medium text-black">
                  {attempt.examLevel}
                </div>

                <div>
                  <div className="font-jp text-[10px] font-medium text-slate-700">受験番号</div>
                  <div className="text-[9px] text-slate-500">Examinee&apos;s Number</div>
                </div>
                <div className="self-center font-mono text-[13px] font-semibold tracking-wide text-black">
                  {attempt.examineeNumber}
                </div>

                <div>
                  <div className="font-jp text-[10px] font-medium text-slate-700">名前</div>
                  <div className="text-[9px] text-slate-500">Name</div>
                </div>
                <div className="self-center text-[13px] font-bold tracking-wide text-black">
                  {attempt.studentName}
                </div>
              </div>
            </div>

            {/* Right 3 QR Codes */}
            <div className="flex items-start gap-6 pr-6 pt-3">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[9px] font-medium text-slate-600">Web Site</span>
                <QRCodeSVG value={hostSettings.websiteUrl || 'https://www.nat-test.com/'} size={52} />
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-[9px] font-medium text-slate-600">Result</span>
                <QRCodeSVG value={resultQrPayload} size={52} />
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-[9px] font-medium text-slate-600">Study Guide</span>
                <QRCodeSVG
                  value={hostSettings.studyGuideUrl || 'https://www.jlpt.jp/'}
                  size={52}
                />
              </div>
            </div>
          </div>

          {/* UPPER SCORE SUMMARY TABLE + PERCENTAGE LEGEND */}
          <div className="mt-4 flex items-start gap-5">
            {/* Left Summary Table */}
            <div className="w-[620px] shrink-0">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#cc0000] text-white">
                    <th className="w-[82px] border border-red-700 px-2 py-1.5" />
                    <th className="w-[215px] border border-red-700 px-2 py-1.5" />
                    <th className="w-[125px] border border-red-700 px-2 py-1 text-center font-medium">
                      <div className="font-jp text-[11px]">得点 / 配点</div>
                      <div className="text-[9px] font-normal">Score / Maximum Score</div>
                    </th>
                    <th className="w-[108px] border border-red-700 px-2 py-1 text-center font-medium">
                      <div className="font-jp text-[10px]">合格基準点</div>
                      <div className="text-[8.5px] font-normal leading-tight">
                        Overall Pass Marks
                        <br />
                        Sectional Pass Marks
                      </div>
                    </th>
                    <th className="w-[90px] border border-red-700 px-2 py-1 text-center font-medium">
                      <div className="font-jp text-[11px]">合否判定</div>
                      <div className="text-[9px] font-normal">Result</div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {/* Row 1: Total Score */}
                  <tr>
                    <td
                      colSpan={2}
                      className="border border-slate-300 bg-[#cc0000] px-2.5 py-2 text-center text-white"
                    >
                      <div className="font-jp text-[11px] font-bold">総合</div>
                      <div className="text-[9.5px]">Total Score</div>
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5 text-center font-mono">
                      <span className="text-[19px] font-bold text-black">
                        {attempt.totalScore}
                      </span>
                      <span className="mx-1 text-[14px] text-slate-600">/</span>
                      <span className="text-[15px] font-medium text-slate-800">
                        {attempt.totalMax}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-[14px] font-semibold text-black">
                      {attempt.overallPassMark}
                    </td>
                    <td
                      rowSpan={3}
                      className="border border-slate-300 bg-white px-2 py-2 text-center align-middle"
                    >
                      {/* Circular PASS / FAIL Stamp */}
                      <div className="mx-auto flex items-center justify-center">
                        {attempt.passed ? (
                          <div className="flex h-[68px] w-[68px] -rotate-6 flex-col items-center justify-center rounded-full border-[2.5px] border-[#d32f2f]/80 bg-red-50/20 text-[#d32f2f]/90 shadow-inner">
                            <div className="flex h-[58px] w-[58px] flex-col items-center justify-center rounded-full border border-[#d32f2f]/60">
                              <span className="font-jp text-[16px] font-extrabold leading-none tracking-widest">
                                合格
                              </span>
                              <span className="mt-1 text-[10px] font-bold tracking-widest">
                                PASS
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex h-[68px] w-[68px] -rotate-6 flex-col items-center justify-center rounded-full border-[2.5px] border-slate-500/80 bg-slate-50 text-slate-600">
                            <div className="flex h-[58px] w-[58px] flex-col items-center justify-center rounded-full border border-slate-400">
                              <span className="font-jp text-[13px] font-extrabold leading-none">
                                不合格
                              </span>
                              <span className="mt-1 text-[10px] font-bold tracking-widest">
                                FAIL
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* Row 2: Scoring Section - Knowledge & Reading */}
                  <tr>
                    <td
                      rowSpan={2}
                      className="border border-slate-300 bg-[#cc0000] px-1.5 py-2 text-center text-white"
                    >
                      <div className="font-jp text-[10.5px] font-bold">得点区分</div>
                      <div className="text-[8.5px] leading-tight">Scoring Section</div>
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-jp text-[10.5px] font-medium text-black">
                      言語知識（文字・語彙・文法）・読解
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5 text-center font-mono text-[13px]">
                      <span className="font-bold text-black">{attempt.knowledgeScore}</span>
                      <span className="mx-1.5 text-slate-500">/</span>
                      <span className="text-slate-700">{attempt.knowledgeMax}</span>
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-[12.5px] text-black">
                      {attempt.knowledgePassMark}
                    </td>
                  </tr>

                  {/* Row 3: Scoring Section - Listening */}
                  <tr>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-jp text-[10.5px] font-medium text-black">
                      聴解
                    </td>
                    <td className="border border-slate-300 px-3 py-1.5 text-center font-mono text-[13px]">
                      <span className="font-bold text-black">{attempt.listeningScore}</span>
                      <span className="mx-1.5 text-slate-500">/</span>
                      <span className="text-slate-700">{attempt.listeningMax}</span>
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono text-[12.5px] text-black">
                      {attempt.listeningPassMark}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-1.5 font-jp text-[9.5px] text-slate-600">
                文字・語彙: Language Knowledge &nbsp; 文字・語彙: Vocabulary &nbsp; 文法: Grammar &nbsp; 読解: Reading &nbsp; 聴解: Listening
              </div>
            </div>

            {/* Right How to Read Percentage */}
            <div className="flex-1 pt-0.5 text-[9.5px] leading-[1.45] text-slate-700">
              <div className="mb-1.5 flex gap-3 font-semibold text-slate-900">
                <span className="font-jp">正答率の見方</span>
                <span>How to Read the Percentage of Correct Answers</span>
              </div>
              <div className="grid grid-cols-[125px_1fr] gap-x-2 gap-y-0.5">
                <span className="font-jp">A = 正答率80.0%以上</span>
                <span>A = Correct answers more than 80.0%</span>
                <span className="font-jp">B = 正答率60.0%～79.9%</span>
                <span>B = 60.0% to 79.9% correct answers</span>
                <span className="font-jp">C = 正答率40.0%～59.9%</span>
                <span>C = 40.0% to 59.9% correct answers</span>
                <span className="font-jp">D = 正答率20.0%～39.9%</span>
                <span>D = 20.0% to 39.9% correct answers</span>
                <span className="font-jp">E = 正答率20.0%未満</span>
                <span>E = Correct answers less than 20.0%</span>
              </div>
            </div>
          </div>

          {/* BOTTOM DETAILED BREAKDOWN TABLE */}
          <div className="mt-3">
            <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
              <thead>
                <tr className="bg-[#cc0000] text-white">
                  <th className="w-[180px] border border-red-700 px-2 py-1.5 text-center">
                    <div className="font-jp text-[11px]">分野</div>
                    <div className="text-[9px] font-normal">Section</div>
                  </th>
                  <th className="w-[70px] border border-red-700 px-2 py-1.5 text-center">
                    <div className="font-jp text-[11px]">問題</div>
                    <div className="text-[9px] font-normal">Question</div>
                  </th>
                  <th className="w-[210px] border border-red-700 px-2 py-1.5 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <div>
                        <div className="font-jp text-[11px]">問題名</div>
                        <div className="text-[9px] font-normal">Name of Question</div>
                      </div>
                      <div className="rounded bg-white p-0.5">
                        <QRCodeSVG
                          value={`${hostSettings.studyGuideUrl || 'https://www.nat-test.com/'}#${attempt.examLevel}`}
                          size={22}
                        />
                      </div>
                    </div>
                  </th>
                  <th className="w-[95px] border border-red-700 px-2 py-1.5 text-center">
                    <div className="font-jp text-[10.5px]">正答数 / 問題数</div>
                    <div className="text-[8.5px] font-normal leading-tight">
                      Correct Answers
                      <br />/ Questions
                    </div>
                  </th>
                  <th className="border border-red-700 px-2 py-1.5 text-center">
                    <div className="font-jp text-[11px]">正答率</div>
                    <div className="text-[9px] font-normal">Percentage of Correct Answers</div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {attempt.breakdown.map((row) => {
                  const greenWidth = Math.min(row.percentage, 80);
                  const redWidth = row.percentage > 80 ? row.percentage - 80 : 0;

                  return (
                    <tr key={row.categoryId} className="h-[22px]">
                      <td className="border border-slate-300 px-2 py-0.5 font-jp text-[10px] text-black">
                        {row.sectionLabelJp}
                      </td>
                      <td className="border border-slate-300 px-2 py-0.5 font-jp text-[10px] text-black">
                        {row.questionNoLabel}
                      </td>
                      <td className="border border-slate-300 px-2 py-0.5 font-jp text-[10px] text-black">
                        {row.questionNameJp}
                      </td>
                      <td className="border border-slate-300 px-2 py-0.5 text-center font-mono text-[10.5px] text-black">
                        {row.correctCount} / {row.totalCount}
                      </td>
                      <td className="border border-slate-300 px-2 py-0.5">
                        <div className="flex items-center gap-2">
                          <span className="w-[54px] shrink-0 text-right font-mono text-[10.5px] text-black">
                            {row.percentage.toFixed(1)}%
                          </span>
                          <span
                            className={`w-[14px] shrink-0 text-center font-bold ${
                              row.grade === 'A'
                                ? 'text-[#cc0000]'
                                : row.grade === 'B' || row.grade === 'C'
                                  ? 'text-[#16a34a]'
                                  : 'text-slate-700'
                            }`}
                          >
                            {row.grade}
                          </span>
                          {/* Dual-color Bar Chart (green up to 80%, red above 80%) */}
                          <div className="relative flex h-[7px] flex-1 items-center bg-slate-100">
                            <div
                              className="h-full bg-[#16a34a]"
                              style={{ width: `${greenWidth}%` }}
                            />
                            {redWidth > 0 && (
                              <div
                                className="h-full bg-[#cc0000]"
                                style={{ width: `${redWidth}%` }}
                              />
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {/* Subtle blank rows at bottom matching reference sheet aesthetic */}
                {Array.from({ length: Math.max(0, 16 - attempt.breakdown.length) }).map((_, i) => (
                  <tr key={`empty_${i}`} className="h-[20px]">
                    <td className="border border-slate-300" />
                    <td className="border border-slate-300" />
                    <td className="border border-slate-300" />
                    <td className="border border-slate-300" />
                    <td className="border border-slate-300" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* FOOTER */}
          <div className="mt-3 text-center font-jp text-[9px] text-slate-600">
            {isJlpt
              ? 'この成績表は Nihongo Mock Test により発行された模擬試験成績証明書です。 This Score Report is issued by Nihongo Mock Test.'
              : '日本語NAT-TEST 模擬試験成績表 — Nihongo Mock Test Score Report (Created for NAT-TEST & JLPT Mock Examinations)'}
          </div>
        </div>
      </div>
    </div>
  );
}
