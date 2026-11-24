# Spec §6.8 (How long it lasts, When the download finishes on the update screen,
# «Continuar sin actualizar», If the download fails), §6.6 and §7 (what the device remembers of a
# cap with Noto not downloaded). How the update screen ends: it has no cap; it stays until the
# download finishes (the app restarts by itself) or the button is tapped (the app enters with
# the version it already has). Times count in seconds since the update screen is shown.
# The restart itself, the loading screen after it and the real download are verified in the QA
# suite (qa/update-screen.md).
Feature: Update outcome

  # Update outcome 1
  # The 10 s cap of the loading screen does not apply: it stays however long it takes, until the
  # first of the end of the download and the tap of the button.
  Scenario Outline: Update outcome 1
    Given the update screen is shown
    And the download completes at <completes> seconds
    And "Continuar sin actualizar" is tapped at <tap> seconds
    Then the update screen is left at <left> seconds
    And the app <result>

    Examples:
      | completes | tap  | left | result                                                                 |
      | 20        | 3600 | 20   | restarts in the new version                                            |
      | 900       | 7200 | 900  | restarts in the new version                                            |
      | 100       | 15   | 15   | enters with the installed version and the download goes on in the background |
      | 2000      | 12   | 12   | enters with the installed version and the download goes on in the background |
      | 0.5       | 600  | 0.5  | restarts in the new version                                            |

  # Update outcome 2
  # If the download fails the screen stays at the percentage it reached, with the same status,
  # and «Continuar sin actualizar» stays enabled.
  Scenario Outline: Update outcome 2
    Given the update screen is shown
    And the app learned of a new version whose download has <total> bytes
    And <stored> bytes of it are stored
    And the download fails
    Then the status is shown as "<status>"
    And "Continuar sin actualizar" is enabled

    Examples:
      | total   | stored  | status           |
      | 7200000 | 3240000 | Descargando 45 % |
      | 10000   | 0       | Descargando 0 %  |
      | 10000   | 9999    | Descargando 99 % |

  # Update outcome 3
  # When the connection returns the download resumes by itself from what was already stored.
  Scenario Outline: Update outcome 3
    Given the update screen is shown
    And the app learned of a new version whose download has <total> bytes
    And <stored> bytes of it are stored
    And the download fails
    And the connection returns and the download resumes until <resumed> bytes are stored
    Then the status is shown as "<status>"

    Examples:
      | total   | stored  | resumed | status           |
      | 7200000 | 3240000 | 5040000 | Descargando 70 % |
      | 10000   | 0       | 9999    | Descargando 99 % |

  # Update outcome 4
  # What the device remembers of a cap with Noto not downloaded is forgotten when Noto is
  # stored, whichever screen stores it, and a new version that changes the set treats it as not
  # stored.
  Scenario Outline: Update outcome 4
    Given the device already remembered a cap with Noto not downloaded
    And a new version changed the emoji set
    And the emoji set is stored <where>
    Then the device does not remember a cap with Noto not downloaded

    Examples:
      | where                  |
      | on the update screen   |
      | in the background      |
