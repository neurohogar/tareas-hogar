# mutation-stamp: sha256=3d80c4bc12fc143e498132d2c6328f17e21b721a200bb95e77df31e51c045a61
# acceptance-mutation-manifest-begin
# {"version":1,"tested_at":"2026-11-24T21:04:58.559142460Z","feature_name":"Update notice","feature_path":"features/update-notice.feature","background_hash":"74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b","implementation_hash":"sha256:79167e64b38726fdcb3e7a5029feeb89f9a3b7c8f6adaec2cb43a61e55f0a037","scenarios":[{"index":0,"name":"Update notice 1","scenario_hash":"18fa3c416cb814fe0ef98c76b8cc95c16868187cdc0979bddf676efbfc1e7e87","mutation_count":10,"result":{"Total":10,"Killed":10,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:58.559142460Z"},{"index":1,"name":"Update notice 2","scenario_hash":"8f1a7695a2b93c777177fbb5671cb2564c8fb66c4ebabdde1be087df6bfd45af","mutation_count":3,"result":{"Total":3,"Killed":3,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:58.559142460Z"},{"index":2,"name":"Update notice 3","scenario_hash":"541646e1c7260c7c930cf9b6827324489dede93634d0e0fc579e18249beb26db","mutation_count":1,"result":{"Total":1,"Killed":1,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:58.559142460Z"}]}
# acceptance-mutation-manifest-end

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
