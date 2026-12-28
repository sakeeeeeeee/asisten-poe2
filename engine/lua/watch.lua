-- Tells when something was copied, until its input is closed. Argument: the title of the window of the game.
-- Prints "ready", then for every copy "game <x> <y>" with the middle of the game's window, or "other". Also says when the
-- game is there: "open", "front" when the player comes to it, and "closed".
-- Never opens the clipboard, and asks nothing of the game: only Windows is asked.
local title = ...
local ffi = require("ffi")
ffi.cdef([[
	typedef struct { long left, top, right, bottom; } RECT;
	unsigned long GetClipboardSequenceNumber(void);
	void *GetClipboardOwner(void);
	void *GetForegroundWindow(void);
	void *FindWindowA(const char *class, const char *title);
	int GetWindowTextA(void *window, char *text, int size);
	int GetClassNameA(void *window, char *text, int size);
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
	class = function(window) return ffi.string(text, user.GetClassNameA(window, text, 256)) end,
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
local poll, isGame = dofile(host.scriptDir .. "/copies.lua")(windows, title)
local x, y = 0, 0

-- Whether there is a window of the game, also behind others.
local function isOpen()
	if known(user.FindWindowA(nil, title)) then
		return true
	end
	local other = known(user.FindWindowA("POEWindowClass", nil))
	return other ~= nil and isGame(other)
end

local round, state = 0, "closed"
local function lookForGame()
	local front = windows.front()
	local now = state
	if front and isGame(front) then
		now = "front"
	elseif round % 40 == 0 then -- Looking through all windows is only needed now and then.
		now = isOpen() and "open" or "closed"
	elseif state == "front" then
		now = "open"
	end
	round = round + 1
	if now ~= state then
		state = now
		say(now)
	end
end

say("ready")
while kernel.PeekNamedPipe(input, nil, 0, nil, nil, nil) ~= 0 do
	lookForGame()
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
