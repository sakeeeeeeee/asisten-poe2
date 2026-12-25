-- Starts PoB without a window and without letting it write anything.
-- Usage, from a script run by pobhost: dofile("<path>/stubs.lua").boot()

local stubs = {
	-- The error for a PoB that was never opened. Its Launch.lua would start PoB's updater.
	FIRST_RUN = "this PoB was never opened (it has a first.run file): open it once, so that it can finish installing",
}

local directory = debug.getinfo(1, "S").source:match("^@(.*)[/\\]")

-- What PoB's HeadlessWrapper.lua adds to the API definitions. That file is
-- not part of an installed PoB.
local function installWrapper()
	__callbackTable__ = {}

	function runCallback(name, ...)
		if __callbackTable__[name] then
			return __callbackTable__[name](...)
		elseif __mainObject__ and __mainObject__[name] then
			return __mainObject__[name](__mainObject__, ...)
		end
	end

	-- PoB downloads through lcurl. Without it PoB stays offline.
	local originalRequire = require
	function require(name)
		if name == "lcurl.safe" then
			return
		end
		return originalRequire(name)
	end

	-- PoB would import a build from the link in the first argument.
	arg = {}
end

-- stdout belongs to the caller, so everything PoB prints goes to `log`.
-- ConPrintf prints through this function too.
local function redirectOutput(log)
	io.output(io.stderr)
	function print(...)
		local parts = { ... }
		for i = 1, select("#", ...) do
			parts[i] = tostring(parts[i])
		end
		log(table.concat(parts, "\t"))
	end
end

local function refuse()
	return nil, "read-only"
end

local function refuseWrites()
	local originalOpen = io.open
	function io.open(path, mode)
		if mode and mode:find("[wa+]") then
			return refuse()
		end
		return originalOpen(path, mode)
	end
	os.remove = refuse
	os.rename = refuse
	-- PoB uses none of these, but they would get around the rules above.
	io.output = refuse
	io.popen = refuse
	os.execute = refuse
end

local function installCompression()
	local ffi = require("ffi")
	ffi.cdef([[
		typedef struct {
			const uint8_t *next_in;
			unsigned int avail_in;
			unsigned long total_in;
			uint8_t *next_out;
			unsigned int avail_out;
			unsigned long total_out;
			const char *msg;
			void *state;
			void *zalloc;
			void *zfree;
			void *opaque;
			int data_type;
			unsigned long adler;
			unsigned long reserved;
		} z_stream;
		const char *zlibVersion(void);
		const char *zError(int code);
		int deflateInit2_(z_stream *stream, int level, int method, int windowBits,
			int memLevel, int strategy, const char *version, int streamSize);
		int deflate(z_stream *stream, int flush);
		int deflateEnd(z_stream *stream);
		int inflateInit2_(z_stream *stream, int windowBits, const char *version, int streamSize);
		int inflate(z_stream *stream, int flush);
		int inflateEnd(z_stream *stream);
	]])
	-- With only a name, Windows would prefer a zlib1.dll among its own files.
	local zlib = ffi.load(ffi.os == "Windows" and host.pobDir .. "\\zlib1.dll" or "z")

	local Z_FINISH, Z_NO_FLUSH = 4, 0
	local Z_OK, Z_STREAM_END = 0, 1
	local Z_BEST_COMPRESSION, Z_DEFLATED, Z_DEFAULT_STRATEGY = 9, 8, 0
	local MAX_WBITS, GZIP, DETECT_HEADER = 15, 16, 32
	local BUFFER_SIZE = 65536

	-- Feeds all of `data` to `step` and collects the output.
	local function run(stream, step, flush, data)
		local buffer = ffi.new("uint8_t[?]", BUFFER_SIZE)
		local output = {}
		stream.next_in, stream.avail_in = data, #data
		local code
		repeat
			stream.next_out, stream.avail_out = buffer, BUFFER_SIZE
			code = step(stream, flush)
			table.insert(output, ffi.string(buffer, BUFFER_SIZE - stream.avail_out))
		until code ~= Z_OK
		if code == Z_STREAM_END then
			return table.concat(output)
		end
		return nil, ffi.string(zlib.zError(code))
	end

	function Deflate(data, isGzip)
		local stream = ffi.new("z_stream")
		local code = zlib.deflateInit2_(stream, Z_BEST_COMPRESSION, Z_DEFLATED,
			isGzip and MAX_WBITS + GZIP or MAX_WBITS, 8, Z_DEFAULT_STRATEGY,
			zlib.zlibVersion(), ffi.sizeof(stream))
		if code ~= Z_OK then
			return nil, ffi.string(zlib.zError(code))
		end
		local result, message = run(stream, zlib.deflate, Z_FINISH, data)
		zlib.deflateEnd(stream)
		return result, message
	end

	function Inflate(data)
		local stream = ffi.new("z_stream")
		local code = zlib.inflateInit2_(stream, MAX_WBITS + DETECT_HEADER,
			zlib.zlibVersion(), ffi.sizeof(stream))
		if code ~= Z_OK then
			return nil, ffi.string(zlib.zError(code))
		end
		local result, message = run(stream, zlib.inflate, Z_NO_FLUSH, data)
		zlib.inflateEnd(stream)
		return result, message
	end
end

-- Starts PoB in the current folder. Raises an error if PoB reports one.
-- log: gets every line that PoB prints; by default they go to stderr.
function stubs.boot(log)
	local firstRun = io.open("first.run")
	if firstRun then
		firstRun:close()
		error(stubs.FIRST_RUN, 0)
	end

	dofile(directory .. "/../vendor/_SimpleGraphic.def.lua")
	installWrapper()
	installCompression()
	redirectOutput(log or function(line)
		io.stderr:write(line, "\n")
	end)
	refuseWrites()

	dofile("Launch.lua")
	runCallback("OnInit")
	runCallback("OnFrame") -- PoB finishes loading in its first frame.
	if __mainObject__.promptMsg then
		error("PoB could not start: " .. StripEscapes(__mainObject__.promptMsg), 0)
	end

	-- PoB sets 400: clean up when memory has grown to four times what is in use. A hundred item checks
	-- in a row then take 2 GB, and a check can wait 7 seconds for the clean-up. With 150 that is 1 GB
	-- and 3 seconds, measured with PoB's lua51.dll under Wine.
	collectgarbage("setpause", 150)
end

return stubs
