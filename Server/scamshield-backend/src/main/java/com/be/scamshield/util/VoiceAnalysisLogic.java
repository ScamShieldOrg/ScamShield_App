package com.be.scamshield.util;

import com.be.scamshield.external.ScamCheckAiClient;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Pure voice-call analysis helpers migrated from proto_voice (gateway.py + rolling_analyzer.py)
 * to preserve exact logic integrity when calling the 2-Tier AI Framework via ScamCheckAiClient.
 */
public final class VoiceAnalysisLogic {

    private static final Pattern SPEAKER_PREFIX = Pattern.compile("(?m)^\\s*(?:Người\\s+)?[AB]\\s*:\\s*");

    public static final List<String> VOICE_SCAM_PHRASES = List.of(
            "công an",
            "viện kiểm sát",
            "tòa án",
            "rửa tiền",
            "lệnh bắt",
            "tài khoản tạm giữ",
            "chuyển tiền xác minh",
            "chuyển khoản ngay",
            "đọc mã otp",
            "mã otp",
            "khóa tài khoản",
            "cài app",
            "trúng thưởng",
            "đường link"
    );

    public record MappedVerdict(
            String verdict,
            double riskScore,
            int tierExecuted,
            String scamType,
            String summary,
            List<String> evidence
    ) { }

    private VoiceAnalysisLogic() { }

    public static List<String> extractVoiceEvidence(String transcript) {
        if (transcript == null || transcript.isBlank()) return List.of();
        String lower = transcript.toLowerCase(Locale.ROOT);
        return VOICE_SCAM_PHRASES.stream()
                .filter(lower::contains)
                .toList();
    }

    public static String stripSpeakerLabels(String transcript) {
        if (transcript == null || transcript.isBlank()) return "";
        String[] lines = transcript.split("\\R");
        StringBuilder out = new StringBuilder();
        for (String line : lines) {
            String cleaned = SPEAKER_PREFIX.matcher(line).replaceFirst("").trim();
            if (!cleaned.isEmpty()) {
                if (!out.isEmpty()) out.append('\n');
                out.append(cleaned);
            }
        }
        return out.toString();
    }

    public static MappedVerdict mapAiResult(ScamCheckAiClient.Result aiResult, String transcript) {
        List<String> evidence = extractVoiceEvidence(transcript);
        if (aiResult == null) {
            return fallbackOnEvidence(evidence, "Chưa thể kết nối dịch vụ AI; đánh giá theo dấu hiệu lời thoại.", 0);
        }

        String rawVerdict = aiResult.verdict() == null ? "UNKNOWN" : aiResult.verdict().toUpperCase(Locale.ROOT);
        int tierExecuted = resolveTierExecuted(aiResult);
        boolean escalated = tierExecuted >= 2;
        double confidence = aiResult.confidence() != null ? aiResult.confidence().doubleValue() : 0.0;
        Double aiRiskScore = aiResult.aiDetails() != null && aiResult.aiDetails().verdict() != null
                && aiResult.aiDetails().verdict().riskScore() != null
                ? aiResult.aiDetails().verdict().riskScore().doubleValue()
                : null;
        String rawScamType = aiResult.aiDetails() != null && aiResult.aiDetails().verdict() != null
                ? aiResult.aiDetails().verdict().scamType()
                : null;
        String rawSummary = aiResult.summary() != null ? aiResult.summary().trim() : "";

        String verdict;
        String summary;
        double riskScore;

        if ("SCAM_RISK".equals(rawVerdict) || "SCAM".equals(rawVerdict) || "SCAM-RISK".equals(rawVerdict)) {
            // Preserve SMS-vs-Voice false-positive guardrail when Tier-2 did not run and no voice cue exists.
            if (!escalated && evidence.isEmpty()) {
                verdict = "LOW_RISK";
                summary = "Hội thoại không chứa dấu hiệu lừa đảo đặc trưng qua điện thoại.";
                riskScore = round1(Math.min(35.0, confidence * 35.0));
            } else {
                verdict = "SCAM_RISK";
                summary = rawSummary.isEmpty() ? "Phát hiện dấu hiệu lừa đảo trong cuộc gọi." : rawSummary;
                double baseScore = aiRiskScore != null ? aiRiskScore : confidence * 100.0;
                riskScore = round1(Math.max(baseScore, 80.0));
            }
        } else if ("LOW_RISK".equals(rawVerdict) || "SAFE".equals(rawVerdict) || "HAM".equals(rawVerdict)) {
            if (evidence.size() >= 2) {
                verdict = "SCAM_RISK";
                summary = "Phát hiện nhiều dấu hiệu kịch bản lừa đảo trong lời thoại cuộc gọi.";
                riskScore = 86.0;
            } else {
                verdict = "LOW_RISK";
                summary = rawSummary.isEmpty() ? "Chưa phát hiện dấu hiệu lừa đảo trong cuộc gọi." : rawSummary;
                double baseScore = aiRiskScore != null ? aiRiskScore : (1.0 - confidence) * 30.0;
                riskScore = round1(Math.min(35.0, Math.max(0.0, baseScore)));
            }
        } else {
            return fallbackOnEvidence(
                    evidence,
                    rawSummary.isEmpty() ? "Chưa đủ bằng chứng để kết luận cuộc gọi." : rawSummary,
                    tierExecuted
            );
        }

        String scamType = "LOW_RISK".equals(verdict)
                ? "Không phải lừa đảo"
                : (rawScamType != null && !rawScamType.isBlank()
                ? rawScamType
                : ("SCAM_RISK".equals(verdict) ? "Lừa đảo qua điện thoại" : "Chưa phân loại"));

        return new MappedVerdict(verdict, riskScore, tierExecuted, scamType, summary, evidence);
    }

    private static MappedVerdict fallbackOnEvidence(List<String> evidence, String fallbackSummary, int tierExecuted) {
        if (evidence.size() >= 2) {
            return new MappedVerdict(
                    "SCAM_RISK",
                    86.0,
                    tierExecuted,
                    "Lừa đảo qua điện thoại",
                    "Phát hiện nhiều dấu hiệu kịch bản lừa đảo trong lời thoại cuộc gọi.",
                    evidence
            );
        }
        return new MappedVerdict("UNKNOWN", 50.0, tierExecuted, "Chưa phân loại", fallbackSummary, evidence);
    }

    private static int resolveTierExecuted(ScamCheckAiClient.Result aiResult) {
        if (aiResult.aiDetails() != null && aiResult.aiDetails().tierExecuted() > 0) {
            return aiResult.aiDetails().tierExecuted();
        }
        String stage = aiResult.stage() == null ? "" : aiResult.stage().toUpperCase(Locale.ROOT);
        if (stage.contains("LLM") || stage.contains("TIER2")) return 2;
        if (stage.contains("VISOBERT")) return 1;
        return 0;
    }

    private static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }
}
