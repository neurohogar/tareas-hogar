# mutation-stamp: sha256=b2c6075cff166d62e7ae89cb128f8f80bcc37349039c7f312fdc120c5315cfec
# acceptance-mutation-manifest-begin
# {"version":1,"tested_at":"2026-11-24T21:04:38.574093532Z","feature_name":"Update download","feature_path":"features/update-download.feature","background_hash":"74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b","implementation_hash":"sha256:b914c199a84f750e0f91cf5d1c672052bfd7ddb939707e38dcaca0e4140689fe","scenarios":[{"index":0,"name":"Update download 1","scenario_hash":"c2e7e0873a230bb78c5722d5a5588092cb636de2e3316702fa04627c138e872e","mutation_count":22,"result":{"Total":22,"Killed":22,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:38.574093532Z"},{"index":1,"name":"Update download 2","scenario_hash":"5933c9997ab96f165a59a863b6e6af2dc6a04b04e7757d66682322a86b295d93","mutation_count":14,"result":{"Total":14,"Killed":14,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:38.574093532Z"},{"index":2,"name":"Update download 3","scenario_hash":"7958c3c58c4e2b23be33179b408023ff050de6fc03e1f6d34ebd1d0f3d36d8e0","mutation_count":4,"result":{"Total":4,"Killed":4,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:38.574093532Z"},{"index":3,"name":"Update download 4","scenario_hash":"f47d34ba979d239d62ce014c690ceef5d26aef66737f5721d09175ee6de9d596","mutation_count":7,"result":{"Total":7,"Killed":7,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:38.574093532Z"},{"index":4,"name":"Update download 5","scenario_hash":"8dba95e0035a22d6d363f8d97f3bc0ec011020aeb6da3f8368b27cdd32e4d266","mutation_count":6,"result":{"Total":6,"Killed":6,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:38.574093532Z"},{"index":5,"name":"Update download 6","scenario_hash":"adcf3d2541b7694b035bd6830ab785611e55e40186d38e3c8a4f46ecd9b7f1cb","mutation_count":6,"result":{"Total":6,"Killed":6,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:38.574093532Z"}]}
# acceptance-mutation-manifest-end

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
