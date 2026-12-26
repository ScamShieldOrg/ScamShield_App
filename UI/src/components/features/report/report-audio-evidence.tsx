"use client"

import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowClockwise,
  CircleNotch,
  Info,
  Microphone,
  Pause,
  Play,
  Sparkle,
  Waveform,
} from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import {
  getAudioRecordingDetail,
  getReportAudioEvidence,
  type ReportAudioEvidenceData,
} from "@/features/report/services/report.service"

const PLAYBACK_SPEEDS = [1, 1.5, 2] as const
const SPEAKER_LINE_PATTERN = /^\s*([^\d:\n][^:\n]{0,29}):\s*(.*)$/

interface DialogueTurn {
  speaker: string | null
  speakerIndex: number
  text: string
}

const SPEAKER_TAG_STYLES = [
  {
    badge:
      "border-sky-200 bg-sky-100 text-sky-900 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200",
    row: "border-sky-200/80 bg-sky-50/40 dark:border-sky-900/60 dark:bg-sky-950/20",
  },
  {
    badge:
      "border-violet-200 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200",
    row: "border-violet-200/80 bg-violet-50/35 dark:border-violet-900/60 dark:bg-violet-950/20",
  },
  {
    badge:
      "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
    row: "border-amber-200/80 bg-amber-50/35 dark:border-amber-900/60 dark:bg-amber-950/20",
  },
] as const

function resolveSpeakerIndex(
  speaker: string,
  speakerMap: Map<string, number>
): number {
  const key = speaker.trim().toLowerCase()
  const existing = speakerMap.get(key)
  if (existing !== undefined) return existing
  let index = speakerMap.size
  if (key === "người nhận" || key === "b" || key === "người b") {
    index = 1
  } else if (key === "người gọi" || key === "a" || key === "người a") {
    index = 0
  }
  speakerMap.set(key, index)
  return index
}

function parseDialogueTurns(transcript: string): DialogueTurn[] {
  const trimmed = transcript.trim()
  if (!trimmed) return []

  const speakerMap = new Map<string, number>()
  const turns: DialogueTurn[] = []
  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const match = SPEAKER_LINE_PATTERN.exec(line)
    if (match) {
      const speaker = match[1].trim()
      const body = (match[2] ?? "").trim()
      if (body) {
        turns.push({
          speaker,
          speakerIndex: resolveSpeakerIndex(speaker, speakerMap),
          text: body,
        })
      }
    } else if (turns.length > 0 && turns[turns.length - 1].speaker !== null) {
      const previous = turns[turns.length - 1]
      turns[turns.length - 1] = {
        ...previous,
        text: `${previous.text} ${line}`,
      }
    } else {
      turns.push({ speaker: null, speakerIndex: 0, text: line })
    }
  }
  return turns
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function HighlightedTranscriptText({
  text,
  keywords,
}: {
  text: string
  keywords: string[]
}) {
  const activeKeywords = useMemo(
    () => keywords.map((k) => k.trim()).filter((k) => k.length >= 2),
    [keywords]
  )

  const segments = useMemo(() => {
    if (activeKeywords.length === 0) return [{ text, match: false }]
    const pattern = new RegExp(activeKeywords.map(escapeRegExp).join("|"), "gi")
    const result: Array<{ text: string; match: boolean }> = []
    let cursor = 0
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0
      if (index > cursor) {
        result.push({ text: text.slice(cursor, index), match: false })
      }
      result.push({ text: match[0], match: true })
      cursor = index + match[0].length
    }
    if (cursor < text.length) {
      result.push({ text: text.slice(cursor), match: false })
    }
    return result.length > 0 ? result : [{ text, match: false }]
  }, [text, activeKeywords])

  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          <mark
            key={index}
            className="rounded bg-rose-100 px-1 py-0.5 font-semibold text-rose-800 dark:bg-rose-950/70 dark:text-rose-200"
          >
            {segment.text}
          </mark>
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        )
      )}
    </>
  )
}

function formatClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const total = Math.floor(seconds)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${String(secs).padStart(2, "0")}`
}

function getRiskMeta(score: number) {
  if (score >= 70) {
    return {
      label: "Rủi ro cao",
      badgeClass:
        "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200",
      titleClass: "text-rose-700 dark:text-rose-300",
    }
  }
  if (score >= 40) {
    return {
      label: "Cảnh báo trung bình",
      badgeClass:
        "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200",
      titleClass: "text-amber-800 dark:text-amber-200",
    }
  }
  return {
    label: "Rủi ro thấp",
    badgeClass:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200",
    titleClass: "text-foreground",
  }
}

export function ReportAudioEvidence({
  reportId,
  moderator = false,
  embedded = false,
}: {
  reportId: number
  moderator?: boolean
  embedded?: boolean
}) {
  const [audio, setAudio] = useState<ReportAudioEvidenceData | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [playback, setPlayback] = useState<string>()
  const [playbackPending, setPlaybackPending] = useState(false)
  const [playbackError, setPlaybackError] = useState(false)
  const [transcript, setTranscript] = useState<string | null>(null)
  const [evidenceCues, setEvidenceCues] = useState<string[]>([])
  const [transcriptExpanded, setTranscriptExpanded] = useState(false)

  const audioRef = useRef<HTMLAudioElement>(null)
  const pendingAutoPlayRef = useRef(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [mediaDuration, setMediaDuration] = useState<number | null>(null)
  const [speedIndex, setSpeedIndex] = useState(0)

  const speed = PLAYBACK_SPEEDS[speedIndex]

  useEffect(() => {
    const controller = new AbortController()
    getReportAudioEvidence(reportId, moderator, false, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setAudio(result)
        setStatus("ready")

        const directTranscript = result?.transcript?.trim() || null
        const directEvidence = Array.isArray(result?.evidence)
          ? result.evidence.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          : []
        if (directTranscript) setTranscript(directTranscript)
        if (directEvidence.length > 0) setEvidenceCues(directEvidence)

        if (!moderator && result?.recordingId && !directTranscript) {
          void getAudioRecordingDetail(result.recordingId, controller.signal)
            .then((detail) => {
              if (controller.signal.aborted || !detail) return
              const detailTranscript = detail.transcript?.trim() || null
              if (detailTranscript) setTranscript(detailTranscript)
              if (Array.isArray(detail.evidence) && detail.evidence.length > 0) {
                setEvidenceCues(
                  detail.evidence.filter(
                    (item): item is string => typeof item === "string" && item.trim().length > 0
                  )
                )
              }
            })
            .catch(() => {})
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error")
      })
    return () => controller.abort()
  }, [reportId, moderator])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    element.playbackRate = speed
  }, [speed, playback])

  async function togglePlayPause() {
    const element = audioRef.current
    if (playback && element) {
      if (isPlaying) {
        element.pause()
        return
      }
      setPlaybackError(false)
      try {
        await element.play()
      } catch {
        setPlaybackError(true)
      }
      return
    }

    setPlaybackPending(true)
    setPlaybackError(false)
    pendingAutoPlayRef.current = true
    try {
      const result = await getReportAudioEvidence(reportId, moderator, true)
      if (!result?.playback?.playbackUrl) throw new Error("Audio unavailable")
      setPlayback(result.playback.playbackUrl)
    } catch {
      pendingAutoPlayRef.current = false
      setPlaybackError(true)
    } finally {
      setPlaybackPending(false)
    }
  }

  function cycleSpeed() {
    setSpeedIndex((current) => (current + 1) % PLAYBACK_SPEEDS.length)
  }

  const dialogueTurns = useMemo(
    () => (transcript ? parseDialogueTurns(transcript) : []),
    [transcript]
  )

  if (status === "ready" && !audio && !embedded) return null

  const Heading = embedded ? "h3" : "h2"
  const AnalysisHeading = embedded ? "h4" : "h3"

  const totalDuration =
    mediaDuration && Number.isFinite(mediaDuration) && mediaDuration > 0
      ? mediaDuration
      : audio?.durationSeconds ?? 0
  const clampedTime = Math.min(currentTime, totalDuration || 0)
  const progressPercent =
    totalDuration > 0 ? Math.min(100, (clampedTime / totalDuration) * 100) : 0

  const hasTranscript = Boolean(transcript && transcript.trim().length > 0)
  const hasAnalysis = Boolean(
    audio &&
      (audio.scamType ||
        audio.summary ||
        audio.verdict ||
        audio.riskScore != null ||
        evidenceCues.length > 0)
  )
  const riskMeta =
    audio?.riskScore != null ? getRiskMeta(audio.riskScore) : null

  return (
    <div className="space-y-3">
      <section
        className={cn(
          "overflow-hidden rounded-xl border border-border",
          embedded ? "bg-muted/20" : "bg-card text-card-foreground"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200">
              <Waveform size={19} aria-hidden="true" />
            </span>
            <div>
              <Heading className="text-sm font-bold leading-tight">
                Bản ghi âm cuộc gọi
              </Heading>
              {totalDuration > 0 && (
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  Thời lượng {formatClock(totalDuration)}
                </p>
              )}
            </div>
          </div>
          {audio && (
            <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
              {playback ? "Sẵn sàng phát" : "Nhấn phát để nghe"}
            </span>
          )}
        </div>

        <div className="p-3.5 sm:p-4">
          {status === "loading" && (
            <p role="status" className="text-sm text-muted-foreground">
              Đang tải minh chứng…
            </p>
          )}
          {status === "error" && (
            <p role="alert" className="text-sm text-destructive">
              Không tải được minh chứng ghi âm.
            </p>
          )}
          {status === "ready" && !audio && (
            <p className="text-sm text-muted-foreground">
              Bản ghi âm không khả dụng.
            </p>
          )}

          {audio && (
            <div className="space-y-3">
              {playback && (
                <audio
                  ref={audioRef}
                  src={playback}
                  preload="metadata"
                  onLoadedMetadata={(event) => {
                    const el = event.currentTarget
                    if (Number.isFinite(el.duration) && el.duration > 0) {
                      setMediaDuration(el.duration)
                    }
                    el.playbackRate = speed
                    if (pendingAutoPlayRef.current) {
                      pendingAutoPlayRef.current = false
                      void el.play().catch(() => {
                        setPlaybackError(true)
                      })
                    }
                  }}
                  onTimeUpdate={(event) => {
                    setCurrentTime(event.currentTarget.currentTime)
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => {
                    setIsPlaying(false)
                    setCurrentTime(0)
                  }}
                  onError={() => {
                    pendingAutoPlayRef.current = false
                    setIsPlaying(false)
                    setPlayback(undefined)
                    setPlaybackError(true)
                  }}
                  className="sr-only"
                />
              )}

              <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-2.5 shadow-2xs sm:gap-3 sm:px-3">
                <button
                  type="button"
                  disabled={playbackPending}
                  onClick={() => void togglePlayPause()}
                  aria-label={
                    isPlaying
                      ? "Tạm dừng bản ghi âm"
                      : playbackError
                        ? "Lấy đường dẫn mới và phát lại"
                        : "Phát bản ghi âm"
                  }
                  className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {playbackPending ? (
                    <CircleNotch size={20} className="animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause size={20} weight="fill" aria-hidden="true" />
                  ) : (
                    <Play size={20} weight="fill" className="translate-x-0.5" aria-hidden="true" />
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <input
                    type="range"
                    min={0}
                    max={totalDuration > 0 ? totalDuration : 100}
                    step={0.1}
                    value={totalDuration > 0 ? clampedTime : 0}
                    disabled={!playback || totalDuration <= 0}
                    aria-label="Vị trí phát bản ghi âm"
                    aria-valuetext={formatClock(clampedTime)}
                    onChange={(event) => {
                      const nextTime = Number(event.currentTarget.value)
                      setCurrentTime(nextTime)
                      if (audioRef.current) {
                        audioRef.current.currentTime = nextTime
                      }
                    }}
                    style={{
                      background: `linear-gradient(to right, var(--primary) ${progressPercent}%, var(--muted) ${progressPercent}%)`,
                    }}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-60"
                  />
                  <div className="flex items-center justify-between text-[11.5px] font-medium text-muted-foreground tabular-nums">
                    <span>{formatClock(clampedTime)}</span>
                    <span>
                      {totalDuration > 0 ? formatClock(totalDuration) : "Chưa rõ"}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={playbackPending}
                  onClick={cycleSpeed}
                  aria-label={`Tốc độ phát ${speed}x`}
                  className="inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-background px-2 text-xs font-bold text-foreground tabular-nums transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                >
                  {speed}x
                </button>

                {hasTranscript && (
                  <button
                    type="button"
                    aria-expanded={transcriptExpanded}
                    aria-label={transcriptExpanded ? "Ẩn bản chép lời" : "Xem bản chép lời"}
                    title={transcriptExpanded ? "Ẩn bản chép lời" : "Xem bản chép lời"}
                    onClick={() => setTranscriptExpanded((current) => !current)}
                    className={cn(
                      "inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      transcriptExpanded
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-muted"
                    )}
                  >
                    <Microphone
                      size={16}
                      weight={transcriptExpanded ? "fill" : "regular"}
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">
                      {transcriptExpanded ? "Ẩn bản chép lời" : "Bản chép lời"}
                    </span>
                  </button>
                )}
              </div>

              {playbackError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  <span>Không phát được bản ghi âm. Vui lòng thử lại.</span>
                  <button
                    type="button"
                    disabled={playbackPending}
                    onClick={() => void togglePlayPause()}
                    className="inline-flex cursor-pointer items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-80"
                  >
                    <ArrowClockwise size={14} aria-hidden="true" />
                    Thử phát lại
                  </button>
                </div>
              )}

              {hasTranscript && transcriptExpanded && (
                <div className="space-y-2.5 rounded-xl border border-border bg-card p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                    <span className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      Bản chép lời cuộc gọi
                    </span>
                    {dialogueTurns.length > 0 && (
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {dialogueTurns.length} lượt thoại
                      </span>
                    )}
                  </div>
                  {dialogueTurns.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Không nhận diện được lời nói rõ ràng trong bản ghi âm này.
                    </p>
                  ) : (
                    <div className="space-y-3 pt-2">
                      {dialogueTurns.map((turn, index) => {
                        const style =
                          SPEAKER_TAG_STYLES[
                            turn.speakerIndex % SPEAKER_TAG_STYLES.length
                          ]
                        return (
                          <div
                            key={index}
                            className={cn(
                              "relative rounded-lg border px-3 pb-2",
                              turn.speaker ? `${style.row} pt-3` : "border-border bg-muted/20 py-2"
                            )}
                          >
                            {turn.speaker && (
                              <span
                                className={cn(
                                  "absolute -top-2.5 left-2.5 inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] leading-none font-bold",
                                  style.badge
                                )}
                              >
                                {turn.speaker}
                              </span>
                            )}
                            <p className="text-sm leading-relaxed text-foreground">
                              <HighlightedTranscriptText
                                text={turn.text}
                                keywords={evidenceCues}
                              />
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {hasAnalysis && audio && (
        <section
          className={cn(
            "space-y-3 rounded-xl border border-border p-4",
            embedded ? "bg-muted/20" : "bg-card text-card-foreground"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AnalysisHeading className="flex items-center gap-2 text-sm font-bold">
              <Sparkle size={17} weight="fill" className="text-sky-700 dark:text-sky-300" aria-hidden="true" />
              Kết quả phân tích AI
            </AnalysisHeading>
            {audio.riskScore != null && riskMeta && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums",
                  riskMeta.badgeClass
                )}
              >
                <span>{riskMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span>{audio.riskScore}/100</span>
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            {audio.scamType && (
              <p className={cn("text-sm font-bold break-words sm:text-base", riskMeta?.titleClass)}>
                {audio.scamType}
              </p>
            )}
            {!audio.scamType && !audio.summary && audio.riskScore == null && audio.verdict && (
              <p className="text-sm font-semibold break-words">{audio.verdict}</p>
            )}
            {audio.summary && (
              <p className="text-sm leading-relaxed break-words text-foreground/85">
                {audio.summary}
              </p>
            )}
            {evidenceCues.length > 0 && (
              <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Dấu hiệu phát hiện">
                {evidenceCues.map((cue) => (
                  <li
                    key={cue}
                    className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    {cue}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="flex items-center gap-1.5 border-t border-border pt-2.5 text-xs text-muted-foreground">
            <Info size={14} className="shrink-0" aria-hidden="true" />
            <span>Kết quả do AI phân tích nên có thể mắc sai sót.</span>
          </p>
        </section>
      )}
    </div>
  )
}
