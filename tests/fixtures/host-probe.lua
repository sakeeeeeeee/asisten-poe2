-- Prints what the host tells Lua. Arguments: a folder to list, then anything.
-- Does not start PoB.
local folder, extra = ...
local missing, message = host.listdir(folder .. "/tidak ada")

io.stdout:write(require("dkjson").encode({
	pobDir = host.pobDir,
	startDir = host.startDir,
	scriptDir = host.scriptDir,
	documents = host.documents(),
	appdata = host.appdata(),
	home = host.home(),
	clockRuns = host.clock() <= host.clock(),
	entries = host.listdir(folder),
	missing = missing == nil and type(message),
	extra = extra,
	inPobFolder = loadfile("Launch.lua") ~= nil,
}))
