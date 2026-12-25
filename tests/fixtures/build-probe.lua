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
