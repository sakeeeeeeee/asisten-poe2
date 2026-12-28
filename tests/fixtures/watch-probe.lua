-- Says what engine/lua/watch.lua would say, without looking at anything. Stays until its input is closed.
io.stdout:write("ready\ngame 960 540\nother\ngame -300 20\n")
io.stdout:flush()
io.stdin:read("*a")
