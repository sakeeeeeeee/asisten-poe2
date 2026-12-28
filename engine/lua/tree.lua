-- The passive tree as a whole, for drawing it and for finding the way in it.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	local function array(list)
		return setmetatable(list or {}, { __jsontype = "array" })
	end

	local KINDS = { Normal = true, Notable = true, Keystone = true, Socket = true, ClassStart = true, AscendClassStart = true }

	-- Cannot be taken before something else is, or only shows up for some characters.
	local function isClosed(spec, node)
		if node.variantRequirement and not (node.variantRequirement.effectId and spec:IsNodeVariantVisible(node)) then
			return true
		end
		for _, id in ipairs(node.unlockConstraint and node.unlockConstraint.nodes or {}) do
			if not (spec.nodes[id] and spec.nodes[id].alloc) then
				return true
			end
		end
		return node.isOnlyWeaponSet or false
	end

	-- The middle of the circle that a connection follows, in the way that PoB draws it, or nil for a straight one.
	local function circleOf(tree, node, other, orbit)
		local dx, dy = other.x - node.x, other.y - node.y
		local distance = math.sqrt(dx * dx + dy * dy)
		if orbit ~= 0 and tree.orbitRadii[math.abs(orbit) + 1] then
			local radius = tree.orbitRadii[math.abs(orbit) + 1] * tree.scaleImage
			if distance > 0 and distance < radius * 2 then
				local aside = math.sqrt(radius * radius - distance * distance / 4) * (orbit > 0 and 1 or -1)
				return node.x + dx / 2 + aside * dy / distance, node.y + dy / 2 - aside * dx / distance, radius
			end
		elseif orbit == 0 and node.g == other.g and node.o == other.o and node.o ~= 0 then
			return node.group.x * tree.scaleImage, node.group.y * tree.scaleImage, tree.orbitRadii[node.o + 1] * tree.scaleImage
		end
	end

	function api.methods.passiveTree()
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local spec = loaded.build.spec
		local tree, isMine = spec.tree, {}
		for _, ascendancy in pairs(spec.curClass.classes) do
			isMine[ascendancy.name] = true
		end
		local nodes, lines, taken, isListed = array(), array(), array(), {}
		local ascendancyStart = json.null
		for id, node in pairsSortByKey(spec.nodes) do
			if KINDS[node.type] and node.x and node.y and #node.linked > 0 and not node.isProxy and not node.isQuestReward
				and (not node.ascendancyName or isMine[node.ascendancyName]) then
				isListed[id] = true
				local links = array()
				for _, other in ipairs(node.linked) do
					if other.id > id then
						table.insert(links, other.id)
					end
				end
				local stats, uncounted = core.describeNode(node)
				table.insert(nodes, {
					id = id, x = round(node.x), y = round(node.y), kind = node.type, name = node.dn or "", stats = stats,
					uncounted = #uncounted > 0 and uncounted or nil, ascendancy = node.ascendancyName, links = links,
					isAttribute = node.isAttribute or nil, isClosed = isClosed(spec, node) or nil,
				})
				if node.type == "AscendClassStart" and node.alloc then
					ascendancyStart = id
				elseif node.alloc and node.type ~= "ClassStart" and not node.isFreeAllocate then
					table.insert(taken, { id = id, set = node.allocMode or 0 })
				end
			end
		end
		for id, node in pairsSortByKey(tree.nodes) do
			for _, connection in ipairs(isListed[id] and node.connections or {}) do
				local other = isListed[connection.id] and tree.nodes[connection.id]
				if other and node.ascendancyName == other.ascendancyName and node.type ~= "ClassStart" and other.type ~= "ClassStart" then
					local x, y, radius = circleOf(tree, node, other, connection.orbit or 0)
					table.insert(lines, { a = id, b = connection.id, cx = x and round(x), cy = y and round(y), r = radius and round(radius) })
				end
			end
		end
		return {
			className = spec.curClassName, ascendancy = spec.curAscendClassName, start = spec.curClass.startNodeId, ascendancyStart = ascendancyStart,
			nodes = nodes, lines = lines, taken = taken,
		}
	end
end
