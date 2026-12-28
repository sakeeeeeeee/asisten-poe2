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

-- Puts an item on by choosing it in the list of a slot, and returns the build file.
function methods.wear(params)
	local build = main.modes["BUILD"]
	local item = new("Item"):Item(params.text)
	build.itemsTab:AddItem(item, true)
	build.itemsTab:PopulateSlots()
	local slot = build.itemsTab.slots[params.slot]
	slot:SetSel(isValueInArray(slot.items, item.id))
	return save(build)
end

-- Takes a passive and those on the way to it, and returns the build file.
function methods.allocate(params)
	local build = main.modes["BUILD"]
	build.spec:AllocNode(build.spec.nodes[params.id])
	return save(build)
end

-- Gives back a passive and everything behind it, and returns the build file.
function methods.refund(params)
	local build = main.modes["BUILD"]
	build.spec:DeallocNode(build.spec.nodes[params.id])
	return save(build)
end

-- Takes the closest jewel socket of the tree, and returns the build file and the socket.
function methods.allocateSocket()
	local build, best = main.modes["BUILD"], nil
	for _, node in pairs(build.spec.nodes) do
		if node.type == "Socket" and not node.alloc and node.path and (not best or node.pathDist < best.pathDist or node.pathDist == best.pathDist and node.id < best.id) then
			best = node
		end
	end
	build.spec:AllocNode(best)
	return { xml = save(build), node = best.id }
end

-- How many points every passive takes, as PoB found it.
function methods.pathDistances()
	local distances = {}
	for id, node in pairs(main.modes["BUILD"].spec.nodes) do
		if not node.alloc and node.path and node.pathDist and node.pathDist < 1000 and not node.ascendancyName and not node.isOnlyWeaponSet and node.type ~= "OnlyImage" and node.type ~= "Mastery" then
			distances[tostring(id)] = node.pathDist
		end
	end
	return distances
end

-- Puts a code in the box for it in PoB, and returns what PoB makes of it.
function methods.readCodeInPob(params)
	local importTab = main.modes["BUILD"].importTab
	importTab.controls.importCodeIn:SetText(params.code, true)
	return { isValid = importTab.importCodeValid, xml = importTab.importCodeXML }
end

-- Lets PoB take the passives in a file for the build planner of the game, and returns how many it knows.
function methods.readPlanner(params)
	local build = main.modes["BUILD"]
	local spec = new("PassiveSpec"):PassiveSpec(build, latestTreeVersion)
	local planned = require("dkjson").decode(params.text)
	require("Modules.BuildExportPoE2").ImportTree(spec, planned)
	local known, count = {}, 0
	for _, node in pairs(spec.allocNodes) do
		known[node.stringId or ""] = true
	end
	for _, passive in ipairs(planned.passives) do
		count = count + (known[passive.id] and 1 or 0)
	end
	return count
end

-- Makes the next calculations break inside PoB.
function methods.breakPob(params)
	local calcsTab = common.classes.CalcsTab
	local original = calcsTab.BuildOutput
	local left = params.times
	function calcsTab.BuildOutput()
		left = left - 1
		if left == 0 then
			calcsTab.BuildOutput = original
		end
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
