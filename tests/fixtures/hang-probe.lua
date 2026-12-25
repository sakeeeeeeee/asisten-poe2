-- Runs the real bridge with two more methods that take the engine away: one that never answers,
-- and one that ends the process like a crash does. An item with "Hangs the Engine" or "Kills the
-- Engine" on it does the same in compareItem.
host.scriptDir = host.scriptDir .. "/../../engine/lua"

local function hang()
	while true do end
end

local originalDofile = dofile
function dofile(path)
	local result = originalDofile(path)
	if path == host.scriptDir .. "/api.lua" then
		result.methods.hang = hang
		local compare = result.methods.compareItem
		function result.methods.compareItem(params)
			if params.text:find("Hangs the Engine") then
				hang()
			elseif params.text:find("Kills the Engine") then
				os.exit(9)
			end
			return compare(params)
		end
	end
	return result
end

dofile(host.scriptDir .. "/bridge.lua")
