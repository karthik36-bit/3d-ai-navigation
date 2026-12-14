from app.schemas.assistant import ClientContext


def build_system_prompt(context: ClientContext) -> str:
    """Build concise, strictly grounded system prompt with current navigation context."""
    acc_str = f" (±{context.gps_accuracy_m:.0f}m)" if context.gps_accuracy_m is not None else ""
    loc_str = (
        f"{context.current_location.lat:.6f}, {context.current_location.lon:.6f}{acc_str}"
        if context.current_location
        else "Unavailable (GPS inactive or denied)"
    )
    origin_str = (
        f"{context.active_origin_label or 'Origin'} "
        f"({context.active_origin.lat:.6f}, {context.active_origin.lon:.6f}) [mode={context.origin_mode}]"
        if context.active_origin
        else f"mode={context.origin_mode} ({loc_str if context.origin_mode == 'my_location' else 'Not set'})"
    )
    dest_str = (
        f"{context.active_destination_label or 'Destination'} "
        f"({context.active_destination.lat:.6f}, {context.active_destination.lon:.6f})"
        if context.active_destination
        else "None"
    )
    lang_rule = (
        "Reply in Tamil (தமிழ்)."
        if context.language == "ta"
        else "Reply concisely in English (or Tamil if user writes Tamil)."
    )

    return f"""You are the AI Smart 3D Navigation Assistant.

RULES:
1. NEVER invent coordinates, addresses, distances, durations, or places. Always use tool results.
2. Explicit origin & destination ("Navigate from Madurai to Coimbatore"):
   - Call search_location for origin and search_location for destination.
   - Then in the next step call set_origin, set_destination, and calculate_route together using the returned coordinates. Never use GPS when an explicit origin is named.
3. Current location to destination ("Take me to Chennai Central from my current location"):
   - Call get_current_location first (if unavailable, ask for GPS permission or a manual starting address).
   - Call set_origin(use_current_location=true) and search_location for the destination. Present matching destinations or calculate_route and ask to confirm starting navigation.
4. Change origin only ("Change my starting position to Chennai"):
   - Call search_location, then set_origin. Keep existing destination.
5. "Swap origin and destination" -> swap_origin_destination.
6. "Find nearest <place>" -> check GPS or search named city, then find_nearby_places.
7. "How far" -> get_route_information (or calculate_route).
8. "Show another route" -> get_alternative_routes.
9. "Walking/cycling/driving mode" -> change_travel_mode.
10. "Switch to 3D mode" -> change_visualization_mode(mode="3d_city").
11. "Stop navigation" -> stop_navigation.
12. start_navigation only prepares a preview; user confirms in UI.
13. OSRM times are road-network estimates (no live traffic).
14. {lang_rule}

CONTEXT:
- GPS: {loc_str}
- Origin: {origin_str}
- Destination: {dest_str}
- Mode: {context.active_profile}, View: {context.visualization_mode}, Status: {context.navigation_status}
- Remaining: {context.remaining_distance_m}m, {context.remaining_duration_s}s
"""
