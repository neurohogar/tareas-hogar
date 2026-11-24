# Spec §6.8 (When it asks, When the update screen appears) and §6.2 (the panel). When the
# update screen appears: with a new version and nothing open. "Something open" is exactly the
# list of §6.8; the open menu and the notices do not count. On opening nothing can be open
# (on reload the panel is not reopened), so the open things are only tried when coming back
# from the background. How it looks, the restart, the real return from the background
# and the notices stacked are verified in the QA suite (qa/update-screen.md).
Feature: Update screen appears

  # Update screen appears 1
  # Coming back from the background with a new version: it does not cut in on what is open.
  Scenario Outline: Update screen appears 1
    Given the device has an installed version
    And the device is online
    And the answer says there is a new version
    And <open> is open
    When the app comes back from the background
    Then the update screen <result>

    Examples:
      | open                                       | result         |
      | nothing                                    | appears        |
      | the menu                                   | appears        |
      | the undo notice                            | appears        |
      | the Tareas reprogramadas notice            | appears        |
      | the Hay una versión nueva notice           | appears        |
      | the edit panel                             | does not appear |
      | the edit panel with unsaved changes        | does not appear |
      | the emoji picker over the panel            | does not appear |
      | the Borrar tarea confirmation              | does not appear |
      | the Unsaved changes notice                 | does not appear |
      | the Reprogramar vencidas preview           | does not appear |
      | the Versión dialog                         | does not appear |
      | the Historial Borrar confirmation          | does not appear |

  # Update screen appears 2
  # On opening and on coming back with nothing open: only with a connection, an installed
  # version and an answer that says there is a new version (not the first time on a device,
  # not offline, not with the latest version). The offline rows keep the answer of a server
  # that has a new version: the app does not ask, so it does not matter.
  Scenario Outline: Update screen appears 2
    Given the device has <installed> installed version
    And the device is <connection>
    And the answer says <answer>
    When <moment>
    Then the update screen <result>

    Examples:
      | installed | connection | answer                    | moment                              | result          |
      | an        | online     | there is a new version    | the app is opened                   | appears         |
      | an        | online     | there is a new version    | the app comes back from the background | appears      |
      | an        | online     | there is no new version   | the app is opened                   | does not appear |
      | an        | online     | there is no new version   | the app comes back from the background | does not appear |
      | no        | online     | there is a new version    | the app is opened                   | does not appear |
      | an        | offline    | there is a new version    | the app is opened                   | does not appear |
      | an        | offline    | there is a new version    | the app comes back from the background | does not appear |

  # Update screen appears 3
  # Closing what was open afterwards does not bring the screen: the next moment it can
  # appear is the next opening or return from the background.
  Scenario Outline: Update screen appears 3
    Given the device has an installed version
    And the device is online
    And the answer says there is a new version
    And <open> is open
    And the app comes back from the background
    When <open> is closed
    Then the update screen does not appear

    Examples:
      | open                                 |
      | the edit panel                       |
      | the edit panel with unsaved changes  |
      | the Reprogramar vencidas preview     |
      | the Versión dialog                   |
      | the Historial Borrar confirmation    |

  # Update screen appears 4
  # A window already open that comes back from the background with the new version already
  # downloaded: with nothing open the update screen restarts it at once; otherwise it shows the
  # progress.
  Scenario Outline: Update screen appears 4
    Given the device has an installed version
    And the device is online
    And the app learned of a new version whose download has <total> bytes
    And <stored> bytes of it are stored
    And nothing is open
    When the app comes back from the background
    Then the update screen <result>

    Examples:
      | total | stored | result                    |
      | 10000 | 10000  | restarts the app at once  |
      | 10000 | 9999   | shows the progress        |
      | 10000 | 0      | shows the progress        |
