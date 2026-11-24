# Spec §6.8 (Size of the download, Progress, Status, The «Versión» dialog) and §6.6
# (a new version that does not change the fonts or the set does not download them
# again). Sizes are in bytes: the sizes of the files of the latest version are what
# build/_app/version.json says. The sizes of the examples are chosen so that rounding
# the megabytes to the nearest or down gives the same text (the spec does not say which).
# What the update screen and the dialog look like is verified in the QA suite
# (qa/update-screen.md).
Feature: Update download

  # Update download 1
  # The size is the sum of the files of the latest version that the device does not have stored:
  # the fonts and the set count only when the device does not have them. Decimal megabytes with
  # one decimal and a comma; below 1 MB, kilobytes without decimals.
  Scenario Outline: Update download 1
    Given the latest version has a precache of <precache> bytes, fonts of <fonts> bytes and an emoji set of <set> bytes
    And the device already stores <stored>
    Then the size of the download is shown as "<size>"

    Examples:
      | precache | fonts  | set     | stored                      | size    |
      | 1400000  | 600000 | 5200000 | nothing                     | 7,2 MB  |
      | 1400000  | 600000 | 5200000 | the fonts                   | 6,6 MB  |
      | 1400000  | 600000 | 5200000 | the emoji set               | 2,0 MB  |
      | 1400000  | 600000 | 5200000 | the fonts and the emoji set | 1,4 MB  |
      | 1449999  | 600000 | 5200000 | the fonts and the emoji set | 1,4 MB  |
      | 1000000  | 600000 | 5200000 | the fonts and the emoji set | 1,0 MB  |
      | 999000   | 600000 | 5200000 | the fonts and the emoji set | 999 KB  |
      | 512000   | 600000 | 5200000 | the fonts and the emoji set | 512 KB  |
      | 1000     | 600000 | 5200000 | the fonts and the emoji set | 1 KB    |

  # Update download 2
  # One bar and one percentage for the whole download: bytes stored over the size of the download,
  # rounded down; 100 % only when everything is stored.
  Scenario Outline: Update download 2
    Given the app learned of a new version whose download has <total> bytes
    And <stored> bytes of it are stored
    Then the progress is shown as "<progress>"

    Examples:
      | total   | stored  | progress |
      | 7200000 | 0       | 0 %      |
      | 7200000 | 3240000 | 45 %     |
      | 10000   | 4599    | 45 %     |
      | 10000   | 9999    | 99 %     |
      | 10000   | 10000   | 100 %    |
      | 3       | 1       | 33 %     |
      | 3       | 2       | 66 %     |

  # Update download 3
  # Status of a latest version that is the current one, or that the app could not ask for.
  Scenario Outline: Update download 3
    Given the app asked whether there is a new version and <answer>
    Then the status is shown as "<status>"

    Examples:
      | answer                                | status                              |
      | the latest version is the current one | Al día                              |
      | it could not ask because it is offline | Sin conexión: no se pudo consultar |

  # Update download 4
  # Status of a new version: the percentage while it downloads and «Lista: tocá Actualizar»
  # only when everything is stored.
  Scenario Outline: Update download 4
    Given the app learned of a new version whose download has <total> bytes
    And <stored> bytes of it are stored
    Then the status is shown as "<status>"

    Examples:
      | total   | stored  | status                 |
      | 7200000 | 0       | Descargando 0 %        |
      | 7200000 | 3240000 | Descargando 45 %       |
      | 10000   | 9999    | Descargando 99 %       |
      | 10000   | 10000   | Lista: tocá Actualizar |

  # Update download 5
  # The «Versión» dialog with a new version: the four lines (the size only while there is a download
  # pending or done) and the buttons (Actualizar only with the download complete).
  Scenario Outline: Update download 5
    Given the app learned of a new version whose download has <total> bytes
    And <stored> bytes of it are stored
    Then the Versión dialog shows the lines <lines>
    And the Versión dialog has the buttons <buttons>

    Examples:
      | total | stored | lines                         | buttons             |
      | 10000 | 4500   | Actual, Última, Estado, Tamaño | Cerrar              |
      | 10000 | 10000  | Actual, Última, Estado, Tamaño | Actualizar, Cerrar  |

  # Update download 6
  # The dialog when there is nothing to download or the app could not ask: no size; offline
  # also without the line of the latest version.
  Scenario Outline: Update download 6
    Given the app asked whether there is a new version and <answer>
    Then the Versión dialog shows the lines <lines>
    And the Versión dialog has the buttons <buttons>

    Examples:
      | answer                                 | lines                  | buttons |
      | the latest version is the current one  | Actual, Última, Estado | Cerrar  |
      | it could not ask because it is offline | Actual, Estado         | Cerrar  |
