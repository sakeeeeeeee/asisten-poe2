-- For the card of the character: what it would be without one piece of gear, to see what that piece does.

-- core: what api.lua shares; see the end of that file.
return function(api, core)
	local HITS = { "Physical", "Fire", "Cold", "Lightning", "Chaos" }

	-- params.slots: each of them is empty once, with everything else as it is. dps: null when PoB has no number, or when the
	-- skill went with the item.
	function api.methods.emptySlots(params)
		local answers = setmetatable({}, { __jsontype = "array" })
		core.aside(function(previous)
			if not previous then
				error({ code = "no_build", message = "load a build first" })
			end
			for i, slotName in ipairs(params.slots) do
				-- A new one each time: an item that goes can take others along, like a quiver with its bow.
				local build = core.openBuild(previous.xml)
				local skill = previous.skill or core.currentSkill(build)
				if skill then
					core.applySkill(build, skill)
				end
				core.takeOff(build, slotName)
				core.recalculate(build)
				-- Items bring skills along, and then the place of the main skill is another one.
				local isThere = skill and (core.isSameSkill(core.currentSkill(build), skill) or core.applySkill(build, skill)) or false
				if previous.enemy then
					core.applyEnemy(build, previous.enemy)
				end
				local hits = setmetatable({}, { __jsontype = "array" })
				for k, type in ipairs(HITS) do
					hits[k] = core.toJsonNumber(build.calcsTab.mainOutput[type .. "MaximumHitTaken"])
				end
				answers[i] = { slot = slotName, dps = isThere and core.pickDps(build, previous.isFull).value or require("dkjson").null, hits = hits }
			end
		end)
		return answers
	end
end
