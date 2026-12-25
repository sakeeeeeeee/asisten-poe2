-- Runs the real bridge with a few more methods, which use the loaded build like PoB's window does.
host.scriptDir = host.scriptDir .. "/../../engine/lua"

-- Lets PoB calculate the build again and returns it as a build file.
local function save(build)
	build.buildFlag = true
	main:OnFrame()
	return build:SaveDB("probe")
end

local methods = {}

function methods.save()
	return save(main.modes["BUILD"])
end

-- Puts an item on, like choosing it in the list of a slot, and returns the build file.
function methods.wear(params)
	local build = main.modes["BUILD"]
	local item = new("Item"):Item(params.text)
	build.itemsTab:AddItem(item, true)
	build.itemsTab.slots[params.slot]:SetSelItemId(item.id)
	build.itemsTab:PopulateSlots()
	return save(build)
end

-- Makes the next calculation with another item break inside PoB.
function methods.breakCalculator()
	local calculator = main.modes["BUILD"].calcsTab.miscCalculator
	local original = calculator[1]
	calculator[1] = function()
		calculator[1] = original
		error("rusak di dalam PoB")
	end
	return true
end

local originalDofile = dofile
function dofile(path)
	local result = originalDofile(path)
	if path == host.scriptDir .. "/api.lua" then
		for name, method in pairs(methods) do
			result.methods[name] = method
		end
	end
	return result
end

dofile(host.scriptDir .. "/bridge.lua")
