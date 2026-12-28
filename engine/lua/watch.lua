-- Tells when something was copied, until its input is closed. Argument: the title of the window of the game.
-- Prints "ready", then for every copy "game <x> <y>" with the middle of the game's window, or "other".
-- Never opens the clipboard, and asks nothing of the game: only Windows is asked.
local title = ...
local ffi = require("ffi")
ffi.cdef([[
	typedef struct { long left, top, right, bottom; } RECT;
	unsigned long GetClipboardSequenceNumber(void);
	void *GetClipboardOwner(void);
	void *GetForegroundWindow(void);
	int GetWindowTextA(void *window, char *text, int size);
	unsigned long GetWindowThreadProcessId(void *window, unsigned long *process);
	int GetWindowRect(void *window, RECT *rect);
	void *GetStdHandle(unsigned long which);
	int PeekNamedPipe(void *pipe, void *buffer, unsigned long size, unsigned long *read, unsigned long *available, unsigned long *left);
	void Sleep(unsigned long milliseconds);
]])
local user, kernel = ffi.load("user32"), ffi.load("kernel32")

local text, process, rect = ffi.new("char[256]"), ffi.new("unsigned long[1]"), ffi.new("RECT[1]")
-- A null pointer is not nil by itself.
local function known(window)
	if window == nil then
		return nil
	end
	return window
end
local windows = {
	number = function() return user.GetClipboardSequenceNumber() end,
	front = function() return known(user.GetForegroundWindow()) end,
	owner = function() return known(user.GetClipboardOwner()) end,
	title = function(window) return ffi.string(text, user.GetWindowTextA(window, text, 256)) end,
	process = function(window)
		user.GetWindowThreadProcessId(window, process)
		return process[0]
	end,
}

local function say(line)
	io.stdout:write(line, "\n")
	io.stdout:flush()
end

local input = kernel.GetStdHandle(-10)
local poll = dofile(host.scriptDir .. "/copies.lua")(windows, title)
local x, y = 0, 0
say("ready")
while kernel.PeekNamedPipe(input, nil, 0, nil, nil, nil) ~= 0 do
	local copied = poll()
	if copied == "game" then
		-- The player may have gone to another window since, but on the same screen in most cases.
		local front = windows.front()
		if front and user.GetWindowRect(front, rect) ~= 0 then
			x, y = math.floor((rect[0].left + rect[0].right) / 2), math.floor((rect[0].top + rect[0].bottom) / 2)
		end
		say(("game %d %d"):format(x, y))
	elseif copied then
		say("other")
	end
	kernel.Sleep(50)
end
