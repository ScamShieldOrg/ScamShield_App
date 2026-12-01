package com.be.scamshield.serviceImpl;

import com.be.scamshield.entity.PartnerProfile;
import com.google.common.net.InternetDomainName;
import java.net.IDN;
import java.net.URI;
import java.util.Comparator;
import org.apache.commons.text.similarity.LevenshteinDistance;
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
        var domainMatch = matchDomain(text, partner,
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
    private static final Pattern DOMAIN_TOKEN = Pattern.compile(
            "(?i)(?<![\\p{L}\\p{N}@._/-])(?:https?://[^\\s<>\"']+|"
            + "(?:[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]{0,61}[\\p{L}\\p{N}])?\\.)+"
            + "[\\p{L}]{2,63}(?::\\d{1,5})?(?:[/\\?#][^\\s<>\"']*)?)");
    private static final Set<String> EXTRA_WORDS = Set.of(
            "login", "signin", "account", "secure", "security", "verify", "support", "online",
            "tuyendung", "vieclam", "nhanthuong", "khuyenmai", "uudai", "dangnhap", "xacthuc",
            "hotro", "taikhoan", "gift", "reward", "rewards", "bonus", "care", "official");


    static Match matchDomain(String text, PartnerProfile partner, boolean brandMentioned) {
        Domain official = parse(partner.getOfficialDomain());
        Set<String> aliases = new HashSet<>();
        String brand = normalize(partner.getBrandName()).replace(" ", "");
        if (brand.length() >= 4) aliases.add(brand);
        if (official != null && official.name().length() >= 4) aliases.add(official.name());
        List<Signal> signals = new ArrayList<>();
        for (Domain candidate : domains(text)) {
            if (official != null) {
                if (candidate.host().equals(official.host()) || candidate.host().endsWith("." + official.host())) {
                    signals.add(new Signal(120, "Nội dung hồ sơ nhắc đến tên miền chính thức"));
                    continue;
                }
                int minLength = Math.min(candidate.name().length(), official.name().length());
                if (!candidate.registered().equals(official.registered())
                        && candidate.name().equals(official.name()) && (minLength >= 5 || brandMentioned)) {
                    signals.add(new Signal(110, "Tên miền giữ phần tên của " + official.host() + " nhưng khác đuôi tên miền"));
                } else {
                    int threshold = minLength >= 8 ? 2 : 1;
                    if (minLength >= 5 || (minLength >= 3 && brandMentioned)) {
                        int distance = new LevenshteinDistance(threshold).apply(candidate.name(), official.name());
                        int maxLength = Math.max(candidate.name().length(), official.name().length());
                        if (distance > 0 && 1.0 - (double) distance / maxLength >= 0.8) {
                            signals.add(new Signal(100 - distance * 10,
                                    "Tên miền gần giống " + official.host() + ", khác " + distance + " ký tự"));
                        }
                    }
                }
            }
            for (String alias : aliases) {
                if (hasExtraWords(candidate.name(), alias)) {
                    signals.add(new Signal(95, "Tên miền chứa tên thương hiệu kèm từ bổ sung"));
                }
            }
        }
        // Several URLs or duplicate evidence must not inflate one domain signal's rank.
        return signals.stream().max(Comparator.comparingInt(Signal::score).thenComparing(Signal::reason))
                .map(signal -> new Match(signal.score(), List.of(signal.reason())))
                .orElseGet(() -> new Match(0, List.of()));
    }

    private static boolean hasExtraWords(String name, String alias) {
        String compact = name.replace("-", "");
        if (compact.startsWith(alias) && EXTRA_WORDS.contains(compact.substring(alias.length()))) return true;
        return compact.endsWith(alias) && EXTRA_WORDS.contains(compact.substring(0, compact.length() - alias.length()));
    }

    private static Set<Domain> domains(String text) {
        Set<Domain> result = new HashSet<>();
        var matcher = DOMAIN_TOKEN.matcher(text == null ? "" : text);
        while (matcher.find()) {
            Domain domain = parse(matcher.group());
            if (domain != null) result.add(domain);
        }
        return result;
    }

    private static Domain parse(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            String input = value.strip().replaceAll("[.,;!?)\\]}]+$", "");
            URI uri = URI.create(input.matches("(?i)^https?://.*") ? input : "https://" + input);
            String authority = uri.getRawAuthority();
            if (authority == null) return null;
            // Only inspect the host: neither a URL path/query nor its userinfo is a domain signal.
            String host = authority.substring(authority.lastIndexOf('@') + 1).replaceFirst(":\\d+$", "");
            host = IDN.toASCII(host, IDN.USE_STD3_ASCII_RULES).toLowerCase(Locale.ROOT)
                    .replaceAll("\\.$", "").replaceFirst("^www\\.", "");
            var domain = InternetDomainName.from(host);
            if (!domain.isUnderPublicSuffix()) return null;
            var registered = domain.topPrivateDomain();
            return new Domain(host, registered.parts().getFirst(), registered.toString());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private record Domain(String host, String name, String registered) { }
    private record Signal(int score, String reason) { }
}
