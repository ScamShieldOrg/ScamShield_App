package com.be.scamshield.serviceImpl;

import com.be.scamshield.entity.PartnerProfile;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** Deterministic identity matching; never infers that a mentioned brand is being impersonated. */
final class PartnerSuggestionMatcher {
    private static final Pattern PHONE = Pattern.compile("(?<![\\p{L}\\p{N}])\\+?\\d[\\d \\t().-]{5,20}\\d(?![\\p{L}\\p{N}])");

    private PartnerSuggestionMatcher() { }

    static String normalize(String value) {
        if (value == null) return "";
        return Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT).replace('đ', 'd').replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
    }

    static Match match(String text, PartnerProfile partner) {
        String body = " " + normalize(text) + " ";
        List<String> reasons = new ArrayList<>();
        int score = 0;
        if (contains(body, partner.getBrandName(), 2)) {
            reasons.add("Tên thương hiệu xuất hiện trong nội dung hồ sơ");
            score += 100;
        }
        if (contains(body, partner.getLegalName(), 4)) {
            reasons.add("Tên pháp lý xuất hiện trong nội dung hồ sơ");
            score += 80;
        }
        var domainMatch = PartnerDomainMatcher.match(text, partner,
                contains(body, partner.getBrandName(), 2));
        reasons.addAll(domainMatch.reasons());
        score += domainMatch.score();
        if (contains(body, partner.getSmsBrandName(), 2)) {
            reasons.add("SMS Brandname xuất hiện trong nội dung hồ sơ");
            score += 90;
        }
        String hotline = phoneKey(partner.getOfficialHotline());
        if (!hotline.isEmpty() && phones(text).contains(hotline)) {
            reasons.add("Nội dung hồ sơ nhắc đến hotline chính thức");
            score += 70;
        }
        return new Match(score, List.copyOf(reasons));
    }

    private static boolean contains(String body, String alias, int minLength) {
        String normalized = normalize(alias);
        return normalized.length() >= minLength && body.contains(" " + normalized + " ");
    }

    private static String phoneKey(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("\\D", "");
        if (digits.startsWith("84") && digits.length() == 11) digits = "0" + digits.substring(2);
        return digits.length() >= 6 ? digits : "";
    }

    private static Set<String> phones(String text) {
        Set<String> result = new HashSet<>();
        var matches = PHONE.matcher(text == null ? "" : text);
        while (matches.find()) result.add(phoneKey(matches.group()));
        return result;
    }

    record Match(int score, List<String> reasons) { }
}
