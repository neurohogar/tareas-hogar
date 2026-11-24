# Spec §6.8 (A version). How a version is shown: its number and the date and
# time of the build, in local time, with the month in words and 24 h time. The number
# comes from the build (the count of commits of the history that is built, D20), so
# here it is just a value. Where the number comes from, build/_app/version.json and
# the look of the label are verified in the QA suite (qa/update-screen.md, Flow 9).
Feature: Version label

  # Version label 1
  # Row 1 is the spec example. The others: first day of the year at five past midnight,
  # last minute of the year, afternoon in 24 h and a one-digit day.
  Scenario Outline: Version label 1
    Given a version with number <number> built at <built>
    Then the version is shown as "<label>"

    Examples:
      | number | built               | label                                          |
      | 412    | 2026-11-24T11:20:00 | Versión 412 · 24 de noviembre de 2026 · 11:20  |
      | 1      | 2026-01-01T00:05:00 | Versión 1 · 1 de enero de 2026 · 00:05         |
      | 260    | 2026-12-31T23:59:59 | Versión 260 · 31 de diciembre de 2026 · 23:59  |
      | 7      | 2026-03-05T17:45:00 | Versión 7 · 5 de marzo de 2026 · 17:45         |
      | 1050   | 2027-09-30T12:00:00 | Versión 1050 · 30 de septiembre de 2027 · 12:00 |
