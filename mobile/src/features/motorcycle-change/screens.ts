import "./routes.ts";
import { registerScreen } from "../../navigation/screen-registry.ts";
import { MotorcycleChangeScreen } from "./MotorcycleChangeScreen.tsx";

registerScreen("motorcycleChange", MotorcycleChangeScreen);
