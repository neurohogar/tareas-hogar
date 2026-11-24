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
