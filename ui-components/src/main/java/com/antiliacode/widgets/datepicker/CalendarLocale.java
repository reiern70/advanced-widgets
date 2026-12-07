/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.antiliacode.widgets.datepicker;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.chrono.IsoChronology;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.format.FormatStyle;
import java.time.temporal.WeekFields;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * What a date picker needs of a locale, from Java's CLDR data: the pattern of a date as the
 * browser side reads it, with the tokens {@code yyyy MM dd HH hh mm a}, the words of the morning
 * and the afternoon, the first day of the week, the templates of a day's name and of a month's
 * title, and the names of the months and the days.
 */
final class CalendarLocale
{
	/** The tokens of a pattern, the longest first, as the browser side reads them. */
	private static final List<String> TOKENS = List.of("yyyy", "MM", "dd", "HH", "hh", "mm", "a");

	/**
	 * The likeliest region of a language, whose first day of the week a locale of the language
	 * alone takes: Java answers Sunday for a language without its region.
	 */
	private static final Map<String, String> LIKELY = Map.ofEntries(Map.entry("ar", "EG"),
		Map.entry("bg", "BG"), Map.entry("bn", "BD"), Map.entry("ca", "ES"), Map.entry("cs", "CZ"),
		Map.entry("da", "DK"), Map.entry("de", "DE"), Map.entry("el", "GR"), Map.entry("en", "US"),
		Map.entry("es", "ES"), Map.entry("et", "EE"), Map.entry("eu", "ES"), Map.entry("fa", "IR"),
		Map.entry("fi", "FI"), Map.entry("fr", "FR"), Map.entry("gl", "ES"), Map.entry("he", "IL"),
		Map.entry("hi", "IN"), Map.entry("hr", "HR"), Map.entry("hu", "HU"), Map.entry("id", "ID"),
		Map.entry("is", "IS"), Map.entry("it", "IT"), Map.entry("ja", "JP"), Map.entry("ko", "KR"),
		Map.entry("lt", "LT"), Map.entry("lv", "LV"), Map.entry("ms", "MY"), Map.entry("nb", "NO"),
		Map.entry("nl", "NL"), Map.entry("nn", "NO"), Map.entry("no", "NO"), Map.entry("pl", "PL"),
		Map.entry("pt", "BR"), Map.entry("ro", "RO"), Map.entry("ru", "RU"), Map.entry("sk", "SK"),
		Map.entry("sl", "SI"), Map.entry("sr", "RS"), Map.entry("sv", "SE"), Map.entry("th", "TH"),
		Map.entry("tr", "TR"), Map.entry("uk", "UA"), Map.entry("vi", "VN"), Map.entry("zh", "CN"));

	/** The language tag of the locale, without its extensions, as the {@code lang} of the box. */
	final String lang;

	/** Whether the clock has twelve hours. */
	final boolean hour12;

	/** How a date, or a date and time, is written, in the tokens. */
	final String pattern;

	/** The words of the morning and the afternoon. */
	final String am;

	final String pm;

	/** The first day of the week, 0 for Sunday to 6 for Saturday. */
	final int firstDay;

	/** The name of a day, with {weekday}, {day}, {month} and {year}. */
	final String dayLabel;

	/** The title of a month, with {month} and {year}. */
	final String monthTitle;

	/** The names of the months, from January, and of the days, from Sunday, long and short. */
	final List<String> months;

	final List<String> monthsShort;

	final List<String> weekdays;

	final List<String> weekdaysShort;

	/**
	 * @param locale
	 *            the locale; the Unicode extensions {@code hc}, {@code fw} and {@code rg} choose the
	 *            clock, the first day of the week and the region of its patterns
	 * @param time
	 *            whether the pattern writes the time too
	 */
	CalendarLocale(Locale locale, boolean time)
	{
		lang = locale.stripExtensions().toLanguageTag();
		String cycle = locale.getUnicodeLocaleType("hc");
		hour12 = cycle != null ? cycle.equals("h11") || cycle.equals("h12")
			: hours(cldr(null, locale)).matches(".*[hK].*");
		pattern = widen(cldr(time ? hour12 ? "yMdhm" : "yMdHm" : "yMd", locale));
		DateTimeFormatter period = DateTimeFormatter.ofPattern("a", locale);
		am = spaced(period.format(LocalTime.of(9, 0)));
		pm = spaced(period.format(LocalTime.of(21, 0)));
		firstDay = WeekFields.of(weekLocale(locale)).getFirstDayOfWeek().getValue() % 7;
		dayLabel = template(DateTimeFormatterBuilder.getLocalizedDateTimePattern(FormatStyle.FULL,
			null, IsoChronology.INSTANCE, locale));
		monthTitle = template(cldr("yMMMM", locale));
		months = names("LLLL", locale, false);
		monthsShort = names("LLL", locale, false);
		weekdays = names("cccc", locale, true);
		weekdaysShort = names("ccc", locale, true);
	}

	/**
	 * @return {@code moment}, a date or a date and time, as the pattern writes it
	 */
	String format(LocalDateTime moment)
	{
		StringBuilder text = new StringBuilder();
		walk(pattern, (token, literal) -> text.append(switch (token == null ? "" : token)
		{
			case "yyyy" -> digits(moment.getYear(), 4);
			case "MM" -> digits(moment.getMonthValue(), 2);
			case "dd" -> digits(moment.getDayOfMonth(), 2);
			case "HH" -> digits(moment.getHour(), 2);
			case "hh" -> digits((moment.getHour() + 11) % 12 + 1, 2);
			case "mm" -> digits(moment.getMinute(), 2);
			case "a" -> moment.getHour() < 12 ? am : pm;
			default -> literal;
		}));
		return text.toString();
	}

	/**
	 * @param symbols
	 *            the symbols of the day, the month, the year, the hour and the minute, apart by
	 *            spaces, such as {@code dd mm yyyy hh mm}
	 * @return the pattern written with the symbols, such as {@code mm/dd/yyyy, hh:mm AM/PM}
	 */
	String placeholder(String symbols)
	{
		String[] names = (symbols + " dd mm yyyy hh mm").trim().split("\\s+");
		StringBuilder text = new StringBuilder();
		walk(pattern, (token, literal) -> text.append(switch (token == null ? "" : token)
		{
			case "dd" -> names[0];
			case "MM" -> names[1];
			case "yyyy" -> names[2];
			case "HH", "hh" -> names[3];
			case "mm" -> names[4];
			case "a" -> am + "/" + pm;
			default -> literal;
		}));
		return text.toString();
	}

	/** The locale whose region gives the first day of the week. */
	private static Locale weekLocale(Locale locale)
	{
		String region = LIKELY.get(locale.getLanguage());
		if (!locale.getCountry().isEmpty() || locale.getUnicodeLocaleType("fw") != null ||
			locale.getUnicodeLocaleType("rg") != null || region == null)
		{
			return locale;
		}
		return new Locale.Builder().setLocale(locale).setRegion(region).build();
	}

	/** The pattern of CLDR for a skeleton, or for the short time with {@code null}. */
	private static String cldr(String skeleton, Locale locale)
	{
		return skeleton == null
			? DateTimeFormatterBuilder.getLocalizedDateTimePattern(null, FormatStyle.SHORT,
				IsoChronology.INSTANCE, locale)
			: DateTimeFormatterBuilder.getLocalizedDateTimePattern(skeleton, IsoChronology.INSTANCE,
				locale);
	}

	/** The letters of a pattern, out of its quoted text. */
	private static String hours(String pattern)
	{
		StringBuilder letters = new StringBuilder();
		parse(pattern, (letter, count, literal) -> letters.append(letter == 0 ? "" : letter));
		return letters.toString();
	}

	/**
	 * A pattern of Java in the tokens: the year with four digits, the month, the day, the hour and
	 * the minute with two, the word of the morning or the afternoon; any other letter left out.
	 */
	private static String widen(String pattern)
	{
		StringBuilder widened = new StringBuilder();
		parse(pattern, (letter, count, literal) -> widened.append(switch (letter)
		{
			case 0 -> literal;
			case 'y', 'u' -> "yyyy";
			case 'M', 'L' -> "MM";
			case 'd' -> "dd";
			case 'h', 'K' -> "hh";
			case 'H', 'k' -> "HH";
			case 'm' -> "mm";
			case 'a', 'b', 'B' -> "a";
			default -> "";
		}));
		return spaced(widened.toString()).strip();
	}

	/** A pattern of Java as a template of the browser side: {weekday}, {day}, {month}, {year}. */
	private static String template(String pattern)
	{
		StringBuilder template = new StringBuilder();
		parse(pattern, (letter, count, literal) -> template.append(switch (letter)
		{
			case 0 -> literal;
			case 'E', 'c' -> "{weekday}";
			case 'd' -> "{day}";
			case 'M', 'L' -> "{month}";
			case 'y', 'u' -> "{year}";
			default -> "";
		}));
		return spaced(template.toString()).strip();
	}

	/** The twelve names of the months, or the seven of the days from Sunday, in a pattern. */
	private static List<String> names(String pattern, Locale locale, boolean days)
	{
		DateTimeFormatter formatter = DateTimeFormatter.ofPattern(pattern, locale);
		List<String> names = new ArrayList<>();
		if (days)
		{
			// the 4th of January 2026 is a Sunday
			for (int i = 0; i < 7; i++)
			{
				names.add(formatter.format(LocalDate.of(2026, 1, 4).plusDays(i)));
			}
		}
		else
		{
			for (int month = 1; month <= 12; month++)
			{
				names.add(formatter.format(LocalDate.of(2026, month, 1)));
			}
		}
		return names;
	}

	/** The no-break spaces of CLDR as plain spaces, as browsers write them. */
	private static String spaced(String text)
	{
		return text.replace(' ', ' ').replace(' ', ' ');
	}

	private static String digits(int number, int count)
	{
		String digits = String.valueOf(Math.abs(number));
		return "0".repeat(Math.max(0, count - digits.length())) + digits;
	}

	/** Calls {@code each} with the tokens of a pattern of the browser side, and its characters. */
	private static void walk(String pattern, Each each)
	{
		int at = 0;
		while (at < pattern.length())
		{
			String token = null;
			for (String candidate : TOKENS)
			{
				if (pattern.startsWith(candidate, at))
				{
					token = candidate;
					break;
				}
			}
			if (token != null)
			{
				each.take(token, "");
				at += token.length();
			}
			else
			{
				int next = pattern.offsetByCodePoints(at, 1);
				each.take(null, pattern.substring(at, next));
				at = next;
			}
		}
	}

	/** Calls {@code each} with the runs of letters of a pattern of Java, and its other text. */
	private static void parse(String pattern, Letters each)
	{
		int at = 0;
		while (at < pattern.length())
		{
			char c = pattern.charAt(at);
			if (c == '\'')
			{
				int end = pattern.indexOf('\'', at + 1);
				if (end == at + 1)
				{
					each.take((char)0, 0, "'");
					at += 2;
					continue;
				}
				end = end < 0 ? pattern.length() : end;
				each.take((char)0, 0, pattern.substring(at + 1, end).replace("''", "'"));
				at = end + 1;
			}
			else if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'))
			{
				int end = at;
				while (end < pattern.length() && pattern.charAt(end) == c)
				{
					end++;
				}
				each.take(c, end - at, "");
				at = end;
			}
			else
			{
				each.take((char)0, 0, String.valueOf(c));
				at++;
			}
		}
	}

	@FunctionalInterface
	private interface Each
	{
		void take(String token, String literal);
	}

	@FunctionalInterface
	private interface Letters
	{
		void take(char letter, int count, String literal);
	}

}
