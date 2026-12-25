-- Tries to write into the PoB folder from inside a started PoB, and prints
-- the answer to each attempt. Every answer must be "read-only".
dofile(host.scriptDir .. "/../../engine/lua/stubs.lua").boot()

local answers = {}
local function attempt(name, func, ...)
	local result, message = func(...)
	answers[name] = result and "allowed" or tostring(message)
	if io.type(result) == "file" then
		result:close()
	end
end

for _, mode in ipairs({ "w", "wb", "a", "w+", "wb+" }) do
	attempt("io.open " .. mode, io.open, "write-probe.txt", mode)
end
attempt("io.open r+", io.open, "changelog.txt", "r+")
attempt("io.output", io.output, "write-probe.txt")
attempt("io.popen", io.popen, "echo > write-probe.txt")
attempt("os.execute", os.execute, "echo > write-probe.txt")
attempt("os.rename", os.rename, "write-probe.txt", "write-probe-2.txt")
attempt("os.remove", os.remove, "write-probe.txt")
MakeDir("write-probe")

io.stdout:write(require("dkjson").encode(answers))
