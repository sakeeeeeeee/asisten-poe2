-- Runs Inflate and Deflate on data from the test and prints the results.
-- Arguments: the same text in zlib and in gzip format, both as base64.
dofile(host.scriptDir .. "/../../engine/lua/stubs.lua").boot()

local base64 = require("base64")
local json = require("dkjson")
local zlibData, gzipData = ...
zlibData, gzipData = base64.decode(zlibData), base64.decode(gzipData)
local text = Inflate(zlibData)

io.stdout:write(json.encode({
	inflatedZlib = text,
	inflatedGzip = Inflate(gzipData),
	deflated = base64.encode(Deflate(text)),
	gzipped = base64.encode(Deflate(text, true)),
	inflatedTruncated = Inflate(zlibData:sub(1, -20)) or json.null,
	inflatedGarbage = Inflate("bukan data zlib") or json.null,
}))
