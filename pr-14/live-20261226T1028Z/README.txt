Plan PR 12, pull request #14: the builder's own log. Host conditions and the coordinator's call are in the pull request's description.

live.log   one run on the built app, times in UTC, started when the host's load came to 7.57:
           10:28Z  npm run db:reset, the one local build (commit cea987b), next start on 127.0.0.1, the host's own Chromium.
                   Beside each capture is what the page said when it was taken. The first tap is by a visitor with no session;
                   the cookie is listed as the browser kept it, never its value.
           The run ends with "captures: exit 1": after the eight captures, the script loaded /vi/cart once more in a tab that
           was no longer in front, and the streamed parts never showed. React shows them from requestAnimationFrame, which a
           browser does not run in a tab in the background; the server answers the same request in full (see the red log).
           So the three checks after it never ran: the stepper and the remove button of the cart page, and the stepper of a
           product with 3 in stock, have been pressed in no browser.
           The 18 errors "Next.js encountered the unstable value Date.now() while prerendering" in this log are the defect
           this run found. Fixed in fef819d.
red-1-asked-ahead-with-a-session.log
           the same build, asked with fetch and no browser: every request that carries a session to the cart or to a product
           page logs that error, 12 in 20 requests, and a page asked for ahead of a visit comes back without the visitor's
           parts. The cart page itself answers in full each time, in under a second. The built-app test holds the server's
           log to "no such line" from fef819d on.
shots/     8 captures of that run, phone first (390 x 844, full page), then 1440 x 900. They show the build of cea987b;
           fef819d changes one function that reads the cookie and nothing a capture shows.

The secret-looking values in these files are the made-up ones of the tests (they are in the repository).
