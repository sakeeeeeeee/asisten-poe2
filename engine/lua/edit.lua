-- Changes the character like the player did in the game: a level, passives, gear and gems. The answer is
-- a new build file. The loaded build, and the file that it came from, stay as they are.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local ATTRIBUTE_NAMES = { Str = "Strength", Dex = "Dexterity", Int = "Intelligence" }

	local function refuse(message)
		error({ code = "bad_change", message = message }, 0)
	end

	-- ---- Passives -------------------------------------------------------------------

	local function nodeOf(build, id)
		return build.spec.nodes[id] or refuse("no such passive: " .. tostring(id))
	end

	-- With everything on the way to it. attribute: what the passives on it that let the player choose become.
	local function take(build, id, attribute)
		local spec, node = build.spec, nodeOf(build, id)
		if node.alloc or not node.path then
			refuse("this passive cannot be taken: " .. node.dn)
		end
		local choices = {}
		for _, other in ipairs(node.path) do
			if other.isAttribute and not other.alloc then
				table.insert(choices, other.id)
			end
		end
		if choices[1] and not ATTRIBUTE_NAMES[attribute] then
			refuse("an attribute has to be chosen for the way to " .. node.dn)
		end
		spec.allocMode = 0
		spec.attributeIndex = choices[1] and spec:GetAttributeIndexForNodeId(choices[1], ATTRIBUTE_NAMES[attribute]) or nil
		spec:AllocNode(node)
		if not spec.nodes[id].alloc then
			refuse("PoB does not take this passive: " .. node.dn)
		end
	end

	-- With everything that is only connected through it.
	local function refund(build, id)
		local node = nodeOf(build, id)
		if not node.alloc or node.isFreeAllocate or #node.depends == 0 then
			refuse("this passive cannot be given back: " .. node.dn)
		end
		build.spec:DeallocNode(node)
	end

	-- ---- Gear -----------------------------------------------------------------------

	-- PoB's slot for a place like the app names it.
	local function slotOf(build, item, place)
		local itemsTab = build.itemsTab
		if itemsTab.slots[place] then
			return itemsTab:IsItemValidForSlot(item, place) and place
		end
		if item.type == "Flask" and place == item.base.subType .. " Flask" then
			return place == "Life Flask" and "Flask 1" or "Flask 2"
		end
		if place == "Charm" then
			local free
			for index = 1, build.calcsTab.mainOutput.CharmLimit or 0 do
				local worn = itemsTab.items[itemsTab.slots["Charm " .. index].selItemId]
				if worn and worn.baseName == item.baseName then
					return "Charm " .. index
				end
				free = free or not worn and "Charm " .. index
			end
			return free
		end
		return core.jewelSlot(build, item, place)
	end

	local function isUsed(itemsTab, item)
		for slotName, slot in pairs(itemsTab.slots) do
			if slot.selItemId == item.id then
				return true
			end
			for _, set in pairs(slot.nodeId and {} or itemsTab.itemSets) do
				if set ~= itemsTab.activeItemSet and set[slotName] and set[slotName].selItemId == item.id then
					return true
				end
			end
		end
		return false
	end

	local function wear(build, text, place)
		local item = core.parseItem(text)
		local slotName = slotOf(build, item, place) or refuse(item.name .. " does not fit in " .. place)
		local itemsTab = build.itemsTab
		local old = itemsTab.items[itemsTab.slots[slotName].selItemId]
		core.wear(build, item, slotName)
		-- Otherwise the file grows with everything that the player ever wore.
		if old and not isUsed(itemsTab, old) then
			itemsTab:DeleteItem(old)
		end
	end

	local function takeOff(build, slotName)
		local itemsTab = build.itemsTab
		local slot = itemsTab.slots[slotName] or refuse("no such slot: " .. tostring(slotName))
		local old = itemsTab.items[slot.selItemId] or refuse("nothing is worn in " .. slotName)
		slot:SetSelItemId(0)
		itemsTab:PopulateSlots()
		if not isUsed(itemsTab, old) then
			itemsTab:DeleteItem(old)
		end
	end

	-- ---- Gems -----------------------------------------------------------------------

	local function groupOf(build)
		return build.skillsTab.socketGroupList[build.mainSocketGroup] or refuse("there is no main skill")
	end

	local function isSupport(gem)
		return gem and gem.gemData and gem.gemData.grantedEffect.support
	end

	-- add: a gem to put in, or nil. remove: the place in the group of the one that comes out, or nil.
	local function changeSupport(build, add, remove)
		local group = groupOf(build)
		if remove and not isSupport(group.gemList[remove]) then
			refuse("no such support gem: " .. tostring(remove))
		end
		local data = add and (build.data.gems[add] or refuse("no such support gem: " .. add))
		if data and not data.grantedEffect.support then
			refuse("this is no support gem: " .. data.name)
		end
		local gem = data and core.newGem(data, 1)
		if remove and gem then
			group.gemList[remove] = gem
		elseif remove then
			table.remove(group.gemList, remove)
		elseif gem then
			table.insert(group.gemList, gem)
		end
		build.skillsTab:ProcessSocketGroup(group)
	end

	local function setGemLevel(build, level)
		local group = groupOf(build)
		local gem = core.mainGem(group, build.calcsTab.mainEnv.player.mainSkill) or refuse("the main skill has no gem")
		if level < 1 or level > (gem.gemData.naturalMaxLevel or 0) or not gem.gemData.grantedEffect.levels[level] then
			refuse("no such level: " .. level)
		end
		gem.level = level
		build.skillsTab:ProcessSocketGroup(group)
	end

	-- ---- All of it ------------------------------------------------------------------

	local function setLevel(build, level)
		if level < 1 or level > 100 or level % 1 ~= 0 then
			refuse("no such level: " .. level)
		end
		build.characterLevel = level
		build.characterLevelAutoMode = false
		build.configTab:BuildModList()
	end

	-- See describeAct in api.lua.
	local function setAct(build, act)
		if act < 1 or act > 7 or act % 1 ~= 0 then
			refuse("no such act: " .. act)
		end
		build.configTab.configSets[build.configTab.activeConfigSetId].input.resistancePenalty = -10 * (act - 1)
		build.configTab:BuildModList()
	end

	local function apply(build, change)
		if change.level then
			setLevel(build, change.level)
		elseif change.act then
			setAct(build, change.act)
		elseif change.take then
			take(build, change.take, change.attribute)
		elseif change.refund then
			refund(build, change.refund)
		elseif change.wear then
			wear(build, change.wear, change.place)
		elseif change.takeOff then
			takeOff(build, change.takeOff)
		elseif change.addSupport or change.removeSupport then
			changeSupport(build, change.addSupport, change.removeSupport)
		elseif change.gemLevel then
			setGemLevel(build, change.gemLevel)
		else
			refuse("unknown change")
		end
		core.recalculate(build)
	end

	-- params.changes: one after the other, and all of them or none.
	function api.methods.editBuild(params)
		if not core.loaded() then
			error({ code = "no_build", message = "load a build first" })
		end
		return core.withCopy(function(build, choose)
			-- The file keeps its own choice of the main skill. Its place can change, because items bring skills along.
			local groups = build.skillsTab.socketGroupList
			local chosen = groups[build.mainSocketGroup]
			choose()
			for _, change in ipairs(params.changes) do
				apply(build, change)
			end
			for index, group in ipairs(groups) do
				if group == chosen then
					build.mainSocketGroup = index
				end
			end
			core.recalculate(build)
			return build:SaveDB("Asisten PoE2")
		end)
	end
end
