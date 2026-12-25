-- What a character can get next without other gear: passives close to those that it has, and support
-- gems for its main skill. This only counts what one step is worth; planning a tree is for PoB itself.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local json = require("dkjson")

	-- A passive further away is a plan and not a next step.
	local MOST_POINTS = 5

	local function loadedBuild()
		local loaded = core.loaded()
		if not loaded then
			error({ code = "no_build", message = "load a build first" })
		end
		return loaded, loaded.build
	end

	-- ---- Passives -------------------------------------------------------------------

	-- The lines of a passive. PoB wraps long ones, and understands them as one.
	local function describeNode(node)
		local stats, uncounted = setmetatable({}, { __jsontype = "array" }), setmetatable({}, { __jsontype = "array" })
		local text, hasMods, hasExtra
		local function finish()
			if text then
				table.insert(stats, text)
				if hasExtra or not hasMods then
					table.insert(uncounted, text)
				end
			end
		end
		for i, line in ipairs(node.sd or {}) do
			if text and line:match("^%l") then
				text = text .. " " .. line
			else
				finish()
				text, hasMods, hasExtra = line, false, false
			end
			local mod = node.mods and node.mods[i]
			hasMods = hasMods or (mod and mod.list and #mod.list > 0) or false
			hasExtra = hasExtra or (mod and mod.extra ~= nil) or false
		end
		finish()
		return stats, uncounted
	end

	-- Rewards of quests are in the tree too, but do not take points.
	local function canTake(node)
		return not node.alloc and node.path and node.pathDist >= 1 and node.pathDist <= MOST_POINTS and #node.path == node.pathDist
			and not node.ascendancyName and not node.isAttribute and not node.isOnlyWeaponSet and not node.isFreeAllocate and not node.isQuestReward and not node.unlockConstraint
			and node.modKey ~= "" and (node.type == "Notable" or node.type == "Normal" and node.pathDist == 1)
	end

	local function listPassives(build)
		local passives = setmetatable({}, { __jsontype = "array" })
		for id, node in pairsSortByKey(build.spec.nodes) do
			if canTake(node) then
				local path, hasAttributes = {}, false
				for i = #node.path, 1, -1 do
					table.insert(path, node.path[i].dn)
					hasAttributes = hasAttributes or node.path[i].isAttribute or false
				end
				local stats, uncounted = describeNode(node)
				table.insert(passives, {
					id = id, name = node.dn, kind = node.type, points = node.pathDist, path = path, hasAttributes = hasAttributes,
					stats = stats, uncounted = uncounted,
				})
			end
		end
		return passives
	end

	-- What the character could give back: a passive with everything behind it, that few points are in.
	local function canRefund(node)
		if not node.alloc or node.ascendancyName or node.isFreeAllocate or node.isQuestReward or (node.allocMode or 0) ~= 0
			or not (node.type == "Notable" or node.type == "Normal") or #node.depends > MOST_POINTS then
			return false
		end
		for _, other in ipairs(node.depends) do
			if other.type ~= "Notable" and other.type ~= "Normal" or (other.allocMode or 0) ~= 0 then
				return false
			end
		end
		return true
	end

	local function listRefunds(build)
		local refunds = setmetatable({}, { __jsontype = "array" })
		for id, node in pairsSortByKey(build.spec.nodes) do
			if canRefund(node) then
				local nodes = setmetatable({}, { __jsontype = "array" })
				for _, other in ipairs(node.depends) do
					table.insert(nodes, { id = other.id, name = other.dn, stats = (describeNode(other)) })
				end
				table.insert(refunds, { id = id, nodes = nodes })
			end
		end
		return refunds
	end

	-- ---- Support gems ---------------------------------------------------------------

	local function mainGroup(build)
		local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
		local skill = build.calcsTab.mainEnv.player.mainSkill
		return group and skill and skill.activeEffect and skill.activeEffect.gemData and group or nil, skill
	end

	local function describeSkill(build)
		local group, skill = mainGroup(build)
		if not group then
			return json.null
		end
		local gems, families = setmetatable({}, { __jsontype = "array" }), {}
		for index, gem in ipairs(group.gemList) do
			local data = gem.gemData
			if data and data.grantedEffect.support then
				table.insert(gems, { index = index, name = data.name, tier = data.Tier or 0, family = data.gemFamily or data.name })
				families[data.name] = true
			end
		end
		local supports = setmetatable({}, { __jsontype = "array" })
		for id, data in pairsSortByKey(build.data.gems) do
			local effect = data.grantedEffect
			-- Those without a tier come from items or the passive tree, or are Lineage gems.
			if effect.support and (data.Tier or 0) > 0 and not effect.isLineage and not effect.legacy and not effect.fromItem and not effect.fromTree
				and not families[data.name] and calcLib.canGrantedEffectSupportActiveSkill(effect, skill) then
				table.insert(supports, { id = id, name = data.name, tier = data.Tier, family = data.gemFamily or data.name, text = effect.description or "" })
			end
		end
		local tier = 1
		for _, other in ipairs(build.skillsTab.socketGroupList) do
			for _, gem in ipairs(other.gemList) do
				if gem.gemData and gem.gemData.grantedEffect.support then
					tier = math.max(tier, gem.gemData.Tier or 0)
				end
			end
		end
		return { name = build.calcsTab.calcs.getActiveSkillDisplayName(skill), tier = tier, gems = gems, supports = supports }
	end

	function api.methods.levelUp()
		local _, build = loadedBuild()
		return { passives = listPassives(build), refunds = listRefunds(build), skill = describeSkill(build) }
	end

	-- ---- Trying ---------------------------------------------------------------------

	-- What is lacking now and was not before.
	local function newlyLacking(before, after)
		local known, lacking = {}, setmetatable({}, { __jsontype = "array" })
		for _, entry in ipairs(before) do
			known[entry.what .. entry.place] = true
		end
		for _, entry in ipairs(after) do
			if not known[entry.what .. entry.place] then
				table.insert(lacking, { what = entry.what, needs = entry.needs, has = entry.has, item = entry.item })
			end
		end
		return lacking
	end

	local function outputWithPassive(build, isFull, id)
		local node = build.spec.nodes[id]
		if not node or not canTake(node) then
			error("no such passive: " .. tostring(id), 0)
		end
		local nodes = {}
		for _, other in ipairs(node.path) do
			nodes[other] = true
		end
		return build.calcsTab:GetMiscCalculator()({ addNodes = nodes }, isFull)
	end

	local function outputWithout(build, isFull, id)
		local node = build.spec.nodes[id]
		if not node or not canRefund(node) then
			error("no such passive: " .. tostring(id), 0)
		end
		local nodes = {}
		for _, other in ipairs(node.depends) do
			nodes[other] = true
		end
		return build.calcsTab:GetMiscCalculator()({ removeNodes = nodes }, isFull)
	end

	local function outputWithGems(build, isFull, remove, add)
		local group = mainGroup(build)
		if not group then
			error("no main skill with gems", 0)
		end
		local original, gems = group.gemList, {}
		for index, gem in ipairs(original) do
			if index ~= remove then
				table.insert(gems, gem)
			end
		end
		if remove and not (original[remove] and original[remove].gemData and original[remove].gemData.grantedEffect.support) then
			error("no such support gem: " .. tostring(remove), 0)
		end
		if add then
			local data = build.data.gems[add]
			if not data or not data.grantedEffect.support then
				error("no such support gem: " .. tostring(add), 0)
			end
			table.insert(gems, {
				level = 1, quality = 0, count = 1, enabled = true, enableGlobal1 = true, enableGlobal2 = true, statSet = {}, statSetCalcs = {},
				gemId = data.id, nameSpec = data.name, skillId = data.grantedEffectId, gemData = data,
			})
		end
		group.gemList = gems
		local ok, output = pcall(function()
			build.skillsTab:ProcessSocketGroup(group)
			return build.calcsTab:GetMiscCalculator()({}, isFull)
		end)
		group.gemList = original
		build.skillsTab:ProcessSocketGroup(group)
		if not ok then
			error(output, 0)
		end
		return output
	end

	local function try(trial)
		local loaded, build = loadedBuild()
		local before = core.describe(build, loaded.isFull)
		local output
		if trial.passive then
			output = outputWithPassive(build, loaded.isFull, trial.passive)
		elseif trial.refund then
			output = outputWithout(build, loaded.isFull, trial.refund)
		else
			output = outputWithGems(build, loaded.isFull, trial.remove, trial.add)
		end
		local after = core.describeOutput(build, output, {})
		local main = build.calcsTab.mainOutput
		return {
			before = before.stats, after = after.stats,
			dps = { before = before.dps, after = core.quickDps(output, before.dps) },
			resistCaps = { before = before.resistCaps, after = after.resistCaps },
			unmet = newlyLacking(before.unmet, after.unmet),
			skillBlocked = json.null,
			mana = main.ManaCost and output.ManaCost and { before = main.ManaCost, after = output.ManaCost } or json.null,
		}
	end

	-- One answer for every trial. A trial that fails gets { error = "..." }, and the others go on.
	function api.methods.tryLevelUp(params)
		local results = setmetatable({}, { __jsontype = "array" })
		for i, trial in ipairs(params.trials) do
			local ok, result = pcall(try, trial)
			results[i] = ok and result or { error = type(result) == "table" and result.message or tostring(result) }
		end
		return results
	end
end
