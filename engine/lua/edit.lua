-- Changes the character like the player did in the game: a level, passives, gear and gems. The answer is
-- a new build file. The loaded build, and the file that it came from, stay as they are.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	local ATTRIBUTE_NAMES = { Str = "Strength", Dex = "Dexterity", Int = "Intelligence" }

	local function refuse(message)
		error({ code = "bad_change", message = message }, 0)
	end

	-- ---- Passives -------------------------------------------------------------------

	local function nodeOf(build, id)
		return build.spec.nodes[id] or refuse("no such passive: " .. tostring(id))
	end

	-- With everything on the way to it. attribute: what the passives on it that let the player choose become.
	-- option: which of its forms it gets, for some rewards of quests.
	local function take(build, id, attribute, option)
		local spec, node = build.spec, nodeOf(build, id)
		if node.alloc or not node.path then
			refuse("this passive cannot be taken: " .. node.dn)
		end
		if node.isMultipleChoiceVariant then
			local form = spec.tree.nodes[id].options[option or 0] or refuse("a form has to be chosen for " .. node.dn)
			spec:SwitchVariantNode(id, form.effectId)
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

	-- ids: a way that the app has found, one after the other.
	local function takeAll(build, ids, attribute)
		if not ids[1] then
			refuse("no passives")
		end
		for _, id in ipairs(ids) do
			take(build, id, attribute)
		end
	end

	-- With everything that is only connected through it.
	local function refund(build, id)
		local spec, node = build.spec, nodeOf(build, id)
		if node.alloc and node.isQuestReward then
			-- Connected to nothing, so nothing goes with it.
			spec:DeallocSingleNode(node)
			spec:BuildAllDependsAndPaths()
			return
		end
		if not node.alloc or node.isFreeAllocate or #node.depends == 0 then
			refuse("this passive cannot be given back: " .. node.dn)
		end
		spec:DeallocNode(node)
	end

	-- ids: at the edge first, so that every one of them goes alone.
	local function refundAll(build, ids)
		if not ids[1] then
			refuse("no passives")
		end
		for _, id in ipairs(ids) do
			local node = nodeOf(build, id)
			if node.alloc and #node.depends > 1 then
				refuse("another passive goes with it: " .. node.dn)
			end
			refund(build, id)
		end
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

	-- index: the place of the group of a skill, or nil for the main skill.
	local function groupOf(build, index)
		return build.skillsTab.socketGroupList[index or build.mainSocketGroup] or refuse("there is no such skill")
	end

	local function isSupport(gem)
		return gem and gem.gemData and gem.gemData.grantedEffect.support
	end

	-- The gem that gives the skill of the group, or nil for one of an item or the weapon.
	local function skillGem(group)
		for _, gem in ipairs(group.source and {} or group.gemList) do
			if gem.gemData and not isSupport(gem) then
				return gem
			end
		end
	end

	-- add: a gem to put in, or nil. remove: the place in the group of the one that comes out, or nil.
	local function changeSupport(build, group, add, remove)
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

	local function hasLevel(data, level)
		return level >= 1 and level <= (data.naturalMaxLevel or 0) and data.grantedEffect.levels[level] ~= nil
	end

	local function setGemLevel(build, group, level)
		local isMain = group == build.skillsTab.socketGroupList[build.mainSocketGroup]
		local gem = isMain and core.mainGem(group, build.calcsTab.mainEnv.player.mainSkill) or skillGem(group) or refuse("this skill has no gem")
		if not hasLevel(gem.gemData, level) then
			refuse("no such level: " .. level)
		end
		gem.level = level
		build.skillsTab:ProcessSocketGroup(group)
	end

	-- Gems of skills that a player can have. PoB also has the attacks of the weapons, and skills of items.
	local function isSkillGem(id, data)
		local effect = data.grantedEffect
		return not effect.support and not effect.legacy and not effect.fromItem and not effect.fromTree and (data.naturalMaxLevel or 0) > 1
			and not id:match("PlayerDefault")
	end

	-- The first one becomes the main skill, because until then there is only the attack of the weapon.
	local function addSkill(build, choice, id, level)
		local data = build.data.gems[id]
		if not data or not isSkillGem(id, data) then
			refuse("no such skill gem: " .. tostring(id))
		elseif not hasLevel(data, level or 1) then
			refuse("no such level: " .. level)
		end
		local group = { label = "", enabled = true, gemList = { core.newGem(data, level or 1) } }
		table.insert(build.skillsTab.socketGroupList, group)
		build.skillsTab:ProcessSocketGroup(group)
		if not choice.group or choice.group.source then
			choice.group = group
		end
	end

	local function removeSkill(build, choice, index)
		local groups = build.skillsTab.socketGroupList
		local group = groups[index]
		if not group or group.source then
			refuse("this skill cannot be removed: " .. index)
		end
		table.remove(groups, index)
		if group == choice.group then
			choice.group = nil
			for _, other in ipairs(groups) do
				choice.group = choice.group or not other.source and other or nil
			end
			choice.group = choice.group or groups[1]
		end
		for i, other in ipairs(groups) do
			if other == choice.group then
				build.mainSocketGroup = i
			end
		end
	end

	local function setAscendancy(build, name)
		for id, class in pairs(build.spec.curClass.classes) do
			if class.name == name then
				return build.spec:SelectAscendClass(id)
			end
		end
		refuse("no such ascendancy: " .. tostring(name))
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
	core.takeOff = takeOff
	core.setAct = setAct
	core.setLevel = setLevel
	core.takeAll = takeAll

	-- choice.group: the group of the main skill in the file.
	local function apply(build, change, choice)
		if change.level then
			setLevel(build, change.level)
		elseif change.act then
			setAct(build, change.act)
		elseif change.take then
			take(build, change.take, change.attribute, change.option)
		elseif change.takeAll then
			takeAll(build, change.takeAll, change.attribute)
		elseif change.ascendancy then
			setAscendancy(build, change.ascendancy)
		elseif change.addSkill then
			addSkill(build, choice, change.addSkill, change.gemLevel)
		elseif change.removeSkill then
			removeSkill(build, choice, change.removeSkill)
		elseif change.refund then
			refund(build, change.refund)
		elseif change.refundAll then
			refundAll(build, change.refundAll)
		elseif change.wear then
			wear(build, change.wear, change.place)
		elseif change.takeOff then
			takeOff(build, change.takeOff)
		elseif change.addSupport or change.removeSupport then
			changeSupport(build, groupOf(build, change.group), change.addSupport, change.removeSupport)
		elseif change.gemLevel then
			setGemLevel(build, groupOf(build, change.group), change.gemLevel)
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
			local choice = { group = groups[build.mainSocketGroup] }
			choose()
			for _, change in ipairs(params.changes) do
				apply(build, change, choice)
			end
			for index, group in ipairs(groups) do
				if group == choice.group then
					build.mainSocketGroup = index
				end
			end
			core.recalculate(build)
			return build:SaveDB("Asisten PoE2")
		end)
	end

	-- ---- A new character ------------------------------------------------------------

	local function namesOf(class)
		local names = setmetatable({}, { __jsontype = "array" })
		for _, ascendancy in pairsSortByKey(class.classes) do
			if ascendancy.name ~= "None" then
				table.insert(names, ascendancy.name)
			end
		end
		return names
	end

	-- What a new character can be, and from which level on a character usually is in an act.
	function api.methods.startOptions()
		return core.withNew(function(build)
			local classes, actLevels = setmetatable({}, { __jsontype = "array" }), setmetatable({}, { __jsontype = "array" })
			for _, class in pairsSortByKey(build.spec.tree.classes) do
				table.insert(classes, { name = class.name, ascendancies = namesOf(class) })
			end
			for _, act in ipairs(build.acts) do
				table.insert(actLevels, act.level)
			end
			return { classes = classes, actLevels = actLevels }
		end)
	end

	function api.methods.newBuild(params)
		return core.withNew(function(build)
			local classId
			for id, class in pairs(build.spec.tree.classes) do
				classId = classId or class.name == params.className and id
			end
			build.spec:SelectClass(classId or refuse("no such class: " .. tostring(params.className)))
			setLevel(build, params.level)
			setAct(build, params.act)
			core.recalculate(build)
			return build:SaveDB("Asisten PoE2")
		end)
	end

	-- ---- What there is to change ----------------------------------------------------

	local function listSlots(build)
		local itemsTab, slots = build.itemsTab, setmetatable({}, { __jsontype = "array" })
		local function add(slotName, label)
			local item = itemsTab.items[itemsTab.slots[slotName].selItemId]
			table.insert(slots, { slot = slotName, label = label, name = item and item.name or json.null, rarity = item and item.rarity or json.null })
		end
		local charms = build.calcsTab.mainOutput.CharmLimit or 0
		local weaponSets = math.max(2, itemsTab:GetWeaponSetCount())
		for _, slot in ipairs(itemsTab.orderedSlots) do
			local charm = tonumber(slot.slotName:match("^Charm (%d)$"))
			if core.isGearSlot(slot) and (slot.weaponSet or 1) <= weaponSets or charm and charm <= charms then
				add(slot.slotName, slot.slotName)
			elseif slot.slotName == "Flask 1" or slot.slotName == "Flask 2" then
				add(slot.slotName, slot.slotName == "Flask 1" and "Life Flask" or "Mana Flask")
			end
		end
		local nodeIds = {}
		for nodeId in pairs(itemsTab.sockets) do
			if build.spec.allocNodes[nodeId] then
				table.insert(nodeIds, nodeId)
			end
		end
		table.sort(nodeIds)
		for i, nodeId in ipairs(nodeIds) do
			add(itemsTab.sockets[nodeId].slotName, "Jewel Socket " .. i)
		end
		return slots
	end

	local function listGroups(build)
		local skills = setmetatable({}, { __jsontype = "array" })
		for index, group in ipairs(build.skillsTab.socketGroupList) do
			local gem = skillGem(group)
			local supports = setmetatable({}, { __jsontype = "array" })
			for i, other in ipairs(group.gemList) do
				if isSupport(other) then
					table.insert(supports, { index = i, name = other.gemData.name })
				end
			end
			local first = group.gemList[1]
			if gem or first and first.gemData then
				table.insert(skills, {
					group = index, name = (gem or first).gemData.name, level = (gem or first).level, maxLevel = gem and gem.gemData.naturalMaxLevel or json.null,
					isMain = index == build.mainSocketGroup, supports = supports,
				})
			end
		end
		return skills
	end

	-- Rewards of quests take no points. Only the player knows which ones the character has.
	local function listQuests(build)
		local quests = setmetatable({}, { __jsontype = "array" })
		for id, node in pairsSortByKey(build.spec.nodes) do
			if node.isQuestReward then
				local original, options = build.spec.tree.nodes[id], setmetatable({}, { __jsontype = "array" })
				local chosen = json.null
				for i, option in ipairs(node.isMultipleChoiceVariant and original.options or {}) do
					if node.alloc and option.name == node.dn then
						chosen = i
					end
					table.insert(options, { name = option.name, stats = setmetatable(copyTable(option.sd or {}, true), { __jsontype = "array" }) })
				end
				table.insert(quests, {
					id = id, name = original.dn, stats = (core.describeNode(node)), isTaken = node.alloc or false, options = options,
					option = chosen,
				})
			end
		end
		table.sort(quests, function(a, b)
			return a.name < b.name
		end)
		return quests
	end

	-- The passives that a player remembers a character by.
	local function listTaken(build)
		local taken = setmetatable({}, { __jsontype = "array" })
		for id, node in pairsSortByKey(build.spec.allocNodes) do
			if (node.type == "Notable" or node.type == "Keystone" or node.type == "Socket") and not node.isQuestReward and not node.isFreeAllocate and #node.depends > 0 then
				table.insert(taken, { id = id, name = node.dn, points = #node.depends, isAscendancy = node.ascendancyName ~= nil })
			end
		end
		table.sort(taken, function(a, b)
			return a.name < b.name or a.name == b.name and a.id < b.id
		end)
		return taken
	end

	-- For the screen where the player changes the character.
	function api.methods.describeBuild()
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local build = loaded.build
		return {
			ascendancy = build.spec.curAscendClassName, ascendancies = namesOf(build.spec.curClass),
			slots = listSlots(build), skills = listGroups(build), quests = listQuests(build), taken = listTaken(build),
		}
	end

	local MOST_GEMS = 12

	-- params.group: the place of a skill, for the supports that work with it. Without it: skill gems.
	function api.methods.findGems(params)
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		local build, words = loaded.build, {}
		for word in tostring(params.query):lower():gmatch("%S+") do
			table.insert(words, word)
		end
		local group = params.group and groupOf(build, params.group)
		local skill = group and (group.displaySkillList or {})[1]
		local found = {}
		for id, data in pairsSortByKey(words[1] and build.data.gems or {}) do
			local effect = data.grantedEffect
			local fits
			if group then
				fits = effect.support and not effect.legacy and not effect.fromItem and not effect.fromTree and (data.Tier or 0) > 0
					and skill and calcLib.canGrantedEffectSupportActiveSkill(effect, skill)
			else
				fits = isSkillGem(id, data)
			end
			local name, isIn = data.name:lower(), true
			for _, word in ipairs(words) do
				isIn = isIn and name:find(word, 1, true) ~= nil
			end
			if fits and isIn then
				local level = 1
				for i = 1, data.naturalMaxLevel or 1 do
					if effect.levels[i] and effect.levels[i].levelRequirement <= build.characterLevel then
						level = i
					end
				end
				table.insert(found, { id = id, name = data.name, text = effect.description or "", level = level, maxLevel = data.naturalMaxLevel or 1 })
			end
		end
		table.sort(found, function(a, b)
			return #a.name < #b.name or #a.name == #b.name and a.id < b.id
		end)
		local gems = setmetatable({}, { __jsontype = "array" })
		for i = 1, math.min(#found, MOST_GEMS) do
			gems[i] = found[i]
		end
		return { gems = gems, more = math.max(0, #found - MOST_GEMS) }
	end
end
