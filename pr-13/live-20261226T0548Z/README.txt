Plan PR 11, pull request #13: the builder's own log. Host conditions and the coordinator's call are in the pull request's description.

red-1-limits-sandbox.log   the new tests for what plan PR 10 carried, run on the unchanged code: 8 fail
green-1-limits-sandbox.log the same two files after the fix: all pass
red-2-discovery.log        the discovery helper with the old logic (.ts files, plain functions only): its test fails
red-3-ready.log            the readiness route while it was public: 7 fail
red-4-pinned-join.log      a join pinned to the template, planted by hand: only the new assertion fails
red-5-one-session.log      eight requests at the same moment with one token: more than one session is left
live.log                   two runs on the built app, with times in UTC:
                           1. 05:03Z  db:reset, the one local build (commit 1622f32), next start, the live checks with curl.
                              The capture script named a Chromium folder that is not on this host, so no browser started.
                              The build's 159 lines "demo: resting, because During prerendering…" are the defect fixed in b3248dd.
                           2. 05:45Z  no rebuild: next start on 127.0.0.1 and the host's Chromium. Beside each capture is what
                              the page said when it was taken, and the cookie as the browser kept it (never its value).
shots/                     14 captures of that second run, phone first (390 x 844), then 1440 x 900

Taken out of live.log before saving: the build host's own network address, which the first next start printed.
The secret-looking values in these files are the made-up ones of the tests (they are in the repository); the addresses
203.0.113.x are the documentation range the tests use.
