# Spec §6.8 (The notice «Hay una versión nueva»). After «Continuar sin actualizar», when the new
# version was found with something open, or when its answer arrived after the cap, the
# download goes on in the background and the notice appears only when it is complete, never
# while it downloads. Times count in seconds since the moment the app learned of the new
# version. Where the notice sits, that it stays until «Actualizar» or the restart, and its
# stacking above the undo notice are verified in the QA suite (qa/update-screen.md).
Feature: Update notice

  # Update notice 1
  # The notice appears when the download is complete and the download is already in the
  # background: at the later of the two moments.
  Scenario Outline: Update notice 1
    Given the download of the new version goes to the background at <background> seconds
    And the download completes at <completes> seconds
    Then the notice "Hay una versión nueva" appears at <notice> seconds

    Examples:
      | background | completes | notice |
      | 0          | 8         | 8      |
      | 5          | 3         | 5      |
      | 5          | 5         | 5      |
      | 20         | 600       | 600    |
      | 0.5        | 0.2       | 0.5    |

  # Update notice 2
  # It never appears while downloading: at any moment before the download completes (or before
  # the download goes to the background) it is not shown.
  Scenario Outline: Update notice 2
    Given the download of the new version goes to the background at <background> seconds
    And the download completes at <completes> seconds
    Then the notice "Hay una versión nueva" is not shown at <moment> seconds

    Examples:
      | background | completes | moment |
      | 0          | 8         | 7.9    |
      | 0          | 8         | 0      |
      | 5          | 600       | 599    |
      | 10         | 12        | 9.9    |

  # Update notice 3
  # The notice works offline and is independent of the connection: the version is already
  # stored, so going offline does not hide it nor change its button.
  Scenario Outline: Update notice 3
    Given the download of the new version goes to the background at 1 seconds
    And the download completes at 4 seconds
    And the connection is lost at <lost> seconds
    Then the notice "Hay una versión nueva" has the button "Actualizar" at <moment> seconds

    Examples:
      | lost | moment |
      | 6    | 7      |
      | 4.5  | 100    |
