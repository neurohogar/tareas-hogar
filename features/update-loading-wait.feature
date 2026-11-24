# mutation-stamp: sha256=e4cd42814efa5093a51d8e4e1ea64ea062f33177f17120683065eec0de7844e4
# acceptance-mutation-manifest-begin
# {"version":1,"tested_at":"2026-11-24T21:04:48.549245474Z","feature_name":"Update loading wait","feature_path":"features/update-loading-wait.feature","background_hash":"74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b","implementation_hash":"sha256:074299b0f0328807da73aac9c41a8bf8a20e332f3e5c000291ce96439b2d82a6","scenarios":[{"index":0,"name":"Update loading wait 1","scenario_hash":"c5189685a04f4941955c36ce21957cb128f14ff8e39f69dcf82d9c8ab5349bc1","mutation_count":17,"result":{"Total":17,"Killed":17,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:48.549245474Z"},{"index":1,"name":"Update loading wait 2","scenario_hash":"03c0835cb0bee5f95782b88c65474ebceb79696ec8f212f8cb8c3d47a12f04ce","mutation_count":8,"result":{"Total":8,"Killed":8,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:48.549245474Z"},{"index":2,"name":"Update loading wait 3","scenario_hash":"67f802792d61aacb3da76b1ff6dd98579168d37e6047dfb9e29892e8a1c23369","mutation_count":6,"result":{"Total":6,"Killed":6,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:48.549245474Z"},{"index":3,"name":"Update loading wait 4","scenario_hash":"46f1c7f26c1dc65d58bbe32d52572cc604882c4fbb8b02953731e6e5fb5e256e","mutation_count":7,"result":{"Total":7,"Killed":7,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:48.549245474Z"},{"index":4,"name":"Update loading wait 5","scenario_hash":"574ba5e965ba5959fd777152ad98d257466987b549ce13a6e72a246b8230fec8","mutation_count":4,"result":{"Total":4,"Killed":4,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:48.549245474Z"},{"index":5,"name":"Update loading wait 6","scenario_hash":"16f0eb81ac823bcb43ee709d38b9217cddb39526a41e7822ffb6cc92341cdf97","mutation_count":4,"result":{"Total":4,"Killed":4,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:48.549245474Z"},{"index":6,"name":"Update loading wait 7","scenario_hash":"162d111e1afcf0b1f4d5d7885de039bddcc8cc6d8348262659444aeb88d0d315","mutation_count":12,"result":{"Total":12,"Killed":12,"Survived":0,"Errors":0},"tested_at":"2026-11-24T21:04:48.549245474Z"}]}
# acceptance-mutation-manifest-end

# Spec §6.6 (What it waits for, 10-second cap, It does not wait for what is not going to
# arrive) and §6.8 (When it asks, When the update screen appears, «Continuar sin actualizar»).
# On opening, with a connection, the loading screen also waits for the answer to "is there a
# new version?", inside its single cap of 10 seconds from the start; offline it waits for
# nothing that comes over the network. An answer that arrives with a new version before the
# cap becomes the update screen; one that arrives after is treated like «Continuar sin
# actualizar». Times count in seconds since the app starts; 30 seconds is something that does
# not arrive before the cap. What the update screen looks like and the real network are
# verified in the QA suite (qa/update-screen.md).
Feature: Update loading wait

  # Update loading wait 1
  # With a session it also waits for the answer, counted toward the cap of 10 s.
  Scenario Outline: Update loading wait 1
    Given the app starts with a session
    And Auth responds immediately
    And the data responds at <data> seconds
    And Atkinson is ready at <atkinson> seconds
    And Noto is ready at <noto> seconds
    And the answer about a new version arrives at <answer> seconds
    Then the loading screen goes away at <exit> seconds

    Examples:
      | data | atkinson | noto | answer | exit |
      | 0.1  | 0.2      | 0.2  | 0.2    | 0.5  |
      | 0.1  | 0.2      | 0.2  | 3      | 3    |
      | 0.1  | 0.2      | 0.2  | 0.9    | 0.9  |
      | 4    | 0.2      | 0.2  | 2      | 4    |
      | 0.1  | 0.2      | 0.2  | 9.9    | 9.9  |
      | 0.1  | 0.2      | 0.2  | 30     | 10   |
      | 30   | 0.2      | 0.2  | 1      | 10   |

  # Update loading wait 2
  # Without a session it waits for the answer too (the version does not depend on the session);
  # Noto keeps downloading behind.
  Scenario Outline: Update loading wait 2
    Given the app starts without a session
    And Auth responds immediately
    And Atkinson is ready at <atkinson> seconds
    And Noto is ready at 30 seconds
    And the answer about a new version arrives at <answer> seconds
    Then the loading screen goes away at <exit> seconds

    Examples:
      | atkinson | answer | exit |
      | 0.2      | 0.2    | 0.5  |
      | 0.2      | 3      | 3    |
      | 2        | 1      | 2    |
      | 0.2      | 30     | 10   |

  # Update loading wait 3
  # Offline it does not ask, so it waits for nothing about a new version: the local cache and
  # the stored fonts decide, and the 0.5 s minimum applies.
  Scenario Outline: Update loading wait 3
    Given the app starts with a session
    And there is no connection
    And Auth responds immediately
    And the data responds at <data> seconds
    And Atkinson is ready at <atkinson> seconds
    And Noto is ready at <noto> seconds
    Then the loading screen goes away at <exit> seconds

    Examples:
      | data | atkinson | noto | exit |
      | 0.2  | 0.2      | 0.2  | 0.5  |
      | 3    | 1        | 1    | 3    |

  # Update loading wait 4
  # Losing the connection with the screen open counts the same: the answer stops being waited
  # for at that moment.
  Scenario Outline: Update loading wait 4
    Given the app starts with a session
    And Auth responds immediately
    And the data responds at <data> seconds
    And Atkinson is ready at 0.2 seconds
    And Noto is ready at 0.2 seconds
    And the answer about a new version arrives at 30 seconds
    And the connection is lost at <lost> seconds
    Then the loading screen goes away at <exit> seconds

    Examples:
      | data | lost | exit |
      | 0.1  | 0.2  | 0.5  |
      | 0.1  | 2    | 2    |
      | 4    | 1    | 4    |
      | 0.1  | 12   | 10   |

  # Update loading wait 5
  # Whether the opening shows the update screen: the answer says there is a new version
  # before the cap; after the cap the app has already entered and the version is treated like
  # «Continuar sin actualizar».
  Scenario Outline: Update loading wait 5
    Given the app starts with a session
    And Auth responds immediately
    And the data responds at 1 seconds
    And Atkinson is ready at 0.2 seconds
    And Noto is ready at 0.2 seconds
    And the answer about a new version arrives at <answer> seconds and says there is a new version
    Then the opening <result>

    Examples:
      | answer | result                                       |
      | 0.2    | shows the update screen                      |
      | 9.9    | shows the update screen                      |
      | 10.5   | enters the app without the update screen     |
      | 12     | enters the app without the update screen     |

  # Update loading wait 6
  # Without a session the update screen appears too, before the sign-in screen.
  Scenario Outline: Update loading wait 6
    Given the app starts without a session
    And Auth responds immediately
    And Atkinson is ready at 0.2 seconds
    And the answer about a new version arrives at <answer> seconds and says there is a new version
    Then the opening <result>

    Examples:
      | answer | result                                   |
      | 0.2    | shows the update screen                  |
      | 9.9    | shows the update screen                  |
      | 12     | enters the app without the update screen |

  # Update loading wait 7
  # «Continuar sin actualizar» on an opening: the app is entered when §6.6 says it has enough
  # (the data and the fonts of that opening, the 0.5 s minimum and the cap of 10 s from the start),
  # and never before the button is tapped; after a long wait it enters at once.
  Scenario Outline: Update loading wait 7
    Given the app starts with a session
    And Auth responds immediately
    And the data responds at <data> seconds
    And Atkinson is ready at 0.2 seconds
    And Noto is ready at 0.2 seconds
    And the answer about a new version arrives at 0.2 seconds and says there is a new version
    And "Continuar sin actualizar" is tapped at <tap> seconds
    Then the app is entered at <exit> seconds

    Examples:
      | data | tap | exit |
      | 0.2  | 0.3 | 0.5  |
      | 0.2  | 2   | 2    |
      | 4    | 1   | 4    |
      | 30   | 1   | 10   |
      | 30   | 15  | 15   |
      | 0.2  | 600 | 600  |
