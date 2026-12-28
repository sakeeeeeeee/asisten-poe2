-- Takes the place of engine/lua/watch.lua in the tests of the window: says what is in the file "salinan" next to it, once
-- for every time that the file is written. Stops when the file says so, or when its input is closed.
local ffi = require("ffi")
ffi.cdef([[
	void *GetStdHandle(unsigned long which);
	int PeekNamedPipe(void *pipe, void *buffer, unsigned long size, unsigned long *read, unsigned long *available, unsigned long *left);
	void Sleep(unsigned long milliseconds);
]])
local kernel = ffi.load("kernel32")
local path = host.scriptDir .. "/salinan"
local function say(text)
	io.stdout:write(text, "\n")
	io.stdout:flush()
end
say("ready")
while kernel.PeekNamedPipe(kernel.GetStdHandle(-10), nil, 0, nil, nil, nil) ~= 0 do
	local file = io.open(path)
	local text = file and file:read("*l")
	if file then
		file:close()
	end
	if text and os.remove(path) then
		if text == "berhenti" then
			error("berhenti sendiri")
		end
		say(text)
	end
	kernel.Sleep(10)
end
