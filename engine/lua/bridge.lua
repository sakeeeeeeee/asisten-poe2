-- Answers one JSON request per line of stdin with one JSON line on stdout.
-- Request: {"id":1,"method":"hello","params":{}}
-- Reply:   {"id":1,"ok":true,"result":...}
--       or {"id":1,"ok":false,"error":{"code":"...","message":"..."}}

dofile(host.scriptDir .. "/stubs.lua").boot()
local api = dofile(host.scriptDir .. "/api.lua")
local json = require("dkjson")

local function handle(request)
	if type(request) ~= "table" or type(request.method) ~= "string" then
		error({ code = "bad_request", message = "expected a JSON object with a method" })
	end
	local params = request.params == nil and {} or request.params
	if type(params) ~= "table" then
		error({ code = "bad_request", message = "params must be an object" })
	end
	local method = api.methods[request.method]
	if not method then
		error({ code = "unknown_method", message = "unknown method: " .. request.method })
	end
	return method(params)
end

local function describeError(err)
	if type(err) == "table" and err.code then
		return { code = err.code, message = err.message }
	end
	print(debug.traceback(tostring(err), 2))
	return { code = "internal", message = tostring(err) }
end

for line in io.stdin:lines() do
	-- A line with very deep nesting makes the parser itself fail.
	local isRead, request = pcall(json.decode, line)
	if not isRead then
		request = nil
	end
	local id = type(request) == "table" and request.id or json.null
	local ok, reply = xpcall(function()
		return json.encode({ id = id, ok = true, result = handle(request) })
	end, describeError)
	if not ok then
		reply = json.encode({ id = id, ok = false, error = reply })
	end
	io.stdout:write(reply, "\n")
	io.stdout:flush()
end
