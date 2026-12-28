-- For importing and exporting: looks at another build without leaving the one that is open, and writes
-- the open one for the build planner in the game. PoB's own module does the writing.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	local function array(list)
		return setmetatable(list or {}, { __jsontype = "array" })
	end

	-- Everything that makes one item different from another with the same name.
	local function describeItem(item)
		local lines = array()
		if (item.quality or 0) > 0 then
			table.insert(lines, "Quality: " .. item.quality)
		end
		if (item.itemSocketCount or 0) > 0 then
			table.insert(lines, "Sockets: " .. item.itemSocketCount)
		end
		for _, modLines in ipairs({ item.enchantModLines, item.runeModLines, item.implicitModLines, item.explicitModLines }) do
			for _, modLine in ipairs(modLines) do
				if item:CheckModLineVariant(modLine) then
					table.insert(lines, core.lineText(modLine))
				end
			end
		end
		if item.corrupted then
			table.insert(lines, "Corrupted")
		end
		return lines
	end

	local function listItems(build, slots)
		local itemsTab, items = build.itemsTab, array()
		for _, slot in ipairs(slots) do
			local item = itemsTab.items[itemsTab.slots[slot.slot].selItemId]
			if item then
				table.insert(items, { slot = slot.slot, label = slot.label, name = item.name, lines = describeItem(item), level = item.requirements.level or 0 })
			end
		end
		return items
	end

	-- What the player took. Rewards of quests are listed elsewhere, and the start is of the class.
	local function listPassives(build)
		local passives = array()
		for id, node in pairsSortByKey(build.spec.allocNodes) do
			if not node.isQuestReward and not node.isFreeAllocate and node.type ~= "ClassStart" and node.type ~= "AscendClassStart" then
				table.insert(passives, {
					id = id, name = node.dn, isBig = node.type == "Notable" or node.type == "Keystone" or node.type == "Socket", set = node.allocMode or 0,
				})
			end
		end
		return passives
	end

	-- What the player set in PoB's Config tab. The act is told apart from it.
	local function listConfig(build)
		local set, config = build.configTab.configSets[build.configTab.activeConfigSetId], array()
		for name, value in pairsSortByKey(set.input) do
			if name ~= "resistancePenalty" then
				table.insert(config, name .. "=" .. tostring(value))
			end
		end
		for _, block in ipairs(set.customModsList or {}) do
			if block.enabled and (block.text or "") ~= "" then
				table.insert(config, block.text)
			end
		end
		return config
	end

	-- params: as for loadBuild.
	function api.methods.inspectBuild(params)
		return core.aside(function()
			local info = api.methods.loadBuild(params)
			local build = core.loaded().build
			local parts = api.methods.describeBuild()
			return {
				info = info, parts = parts, items = listItems(build, parts.slots), passives = listPassives(build), config = listConfig(build),
				versions = #build.treeTab.specList, version = build.spec.title or json.null,
			}
		end)
	end

	function api.methods.plannerFile(params)
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local isThere, planner = pcall(require, "Modules.BuildExportPoE2")
		if not isThere then
			error({ code = "no_planner", message = "this PoB cannot write files for the game: " .. tostring(planner) })
		end
		local function export(build)
			-- Without these PoB writes a file with nothing in it.
			local text, reason = planner.Export(build, { name = params.name }, {
				specIndex = build.treeTab.activeSpec, skillSetId = build.skillsTab.activeSkillSetId, itemSetId = build.itemsTab.activeItemSetId,
			})
			return { text = text or error({ code = "no_planner", message = tostring(reason) }) }
		end
		if not params.steps then
			return export(loaded.build)
		end
		return core.withCopy(function(build)
			local spec = build.spec
			spec.nodeNotes = spec.nodeNotes or {}
			spec.allocMode = 0
			for _, step in ipairs(params.steps) do
				for _, id in ipairs(step.nodes) do
					local node = spec.nodes[id]
					if node and not node.alloc then
						spec:AllocNode(node)
						spec.nodeNotes[id] = step.text
					end
				end
			end
			return export(build)
		end)
	end
end
