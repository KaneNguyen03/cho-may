Plan PR 12, pull request #14: the builder's second log. The coordinator allowed one more build and browser run after the
first (pr-14/live-20261226T1028Z), and then one browser step more with no rebuild. Both are in live.log, times in UTC.

live.log   10:53Z  npm run db:reset, a build of the head a1c1327, next start on 127.0.0.1, the host's own Chromium.
                   It ends "browser checks: exit 1" after two steps: the first tap, and a tap on the header's cart link
                   right after adding, which opened the cart without a reload with the fresh line. The script then waited
                   on a count of its own that also counted the previous page, which Next.js keeps hidden in the document
                   after a navigation without reload. The page was right; the script was not.
           11:01Z  the browser step alone, no rebuild, the same build (BUILD_ID in the log). "browser checks, second step:
                   exit 0". Beside each step is what the page said: the header's count, each line with its quantity and
                   line total, the subtotal.
           Pressed in the browser, with scripts running, in this order: "Thêm vào giỏ" four times, the first as a visitor
           with no session; "+" on a line of the cart; "+" twice quickly; "-"; "Xóa"; three reloads; "+" five times on a
           product with 3 in stock (the stepper stops at 3); "Thêm vào giỏ" for all three (no button is left, and the box
           says so); one more product, then the header's cart link without a reload (the cart holds the product just
           added); a line's link without a reload (the buy box knows the cart holds 1). A second browser with no session,
           at the same time, is told the cart is empty.
           The server's log holds no "while prerendering" line, no "demo: resting" and no failed query in either part.
           Seen and not changed: after "Xóa" the focus is on the page itself (<BODY>), because the button that had it is gone.
browser-checks.mjs  the script that pressed them, as it ran at 11:01Z. It is not a test of the repository.
shots/     4 captures of the head: the cart with two shops on a phone (byte for byte the first run's), the cart after the
           stepper, a product whose whole stock is in the cart, and the cart on a desktop with other lines.

The secret-looking values in these files are the made-up ones of the tests (they are in the repository).
