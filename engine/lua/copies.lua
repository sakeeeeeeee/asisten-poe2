-- Notices that the player copied something in the game, from what Windows tells about the clipboard without opening it:
-- the number that changes with every copy, which window is in front, and which one filled the clipboard.
-- windows: number(), front(), owner(), title(window), process(window). A window that nobody knows is nil.
return function(windows, title)
	local last = windows.number()
	local change

	local function isGame()
		local front, owner = windows.front(), windows.owner()
		return front ~= nil and windows.title(front) == title
			and (owner == nil or windows.process(owner) == windows.process(front))
	end

	-- Returns "game" or "other" once for every copy, or nil. One copy can change the number several times, so it
	-- waits until the number stays the same.
	return function()
		local number = windows.number()
		-- Windows says 0 when it does not want to tell, for example while the screen is locked.
		if number ~= 0 and number ~= last then
			last = number
			change = change ~= "other" and isGame() and "game" or "other"
			return nil
		end
		local done = change
		change = nil
		return done
	end
end
