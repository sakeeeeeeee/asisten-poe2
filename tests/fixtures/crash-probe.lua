-- Runs the real bridge on a PoB that breaks once, while it calculates the first build.
host.scriptDir = host.scriptDir .. "/../../engine/lua"

local originalDofile = dofile
function dofile(path)
	if path == host.scriptDir .. "/api.lua" then -- PoB has started by now.
		local calcsTab = common.classes.CalcsTab
		local original = calcsTab.BuildOutput
		function calcsTab.BuildOutput()
			calcsTab.BuildOutput = original
			error("rusak di dalam PoB")
		end
	end
	return originalDofile(path)
end

dofile(host.scriptDir .. "/bridge.lua")
