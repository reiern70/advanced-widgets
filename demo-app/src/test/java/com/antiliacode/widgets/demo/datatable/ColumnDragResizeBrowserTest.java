/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.antiliacode.widgets.demo.datatable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.List;
import java.util.stream.Stream;

import com.antiliacode.widgets.demo.JettyTestCase;
import com.antiliacode.widgets.demo.SeleniumBrowser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.StaleElementReferenceException;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.interactions.Actions;
import org.openqa.selenium.support.ui.WebDriverWait;

/**
 * Drags the edge of a column with the mouse in each table of the demo whose columns can be
 * resized, and checks the width after the server answered and after a reload (#320). Runs with
 * {@code -Pselenium}, see {@link SeleniumBrowser}.
 */
@EnabledIfSystemProperty(named = "wicket.selenium", matches = "true")
class ColumnDragResizeBrowserTest extends JettyTestCase
{
	private static final int DRAG = 60;

	/**
	 * Counts, into {@code window.answers}, the Ajax calls completed from now on.
	 */
	private static final String COUNT_ANSWERS = """
		window.answers = 0;
		Wicket.Event.subscribe('/ajax/call/complete', function () { window.answers++; });
		""";

	private WebDriver driver;

	private WebDriverWait wait;

	@Override
	@AfterEach
	public void after() throws Exception
	{
		if (driver != null)
		{
			driver.quit();
		}
		super.after();
	}

	/**
	 * @return every browser with each table: its page, the table and the header of the column
	 *         dragged
	 */
	static Stream<Arguments> tables()
	{
		return Stream.of(SeleniumBrowser.values())
			.flatMap(browser -> Stream.of(
				Arguments.of(browser, "dynamic-data-table", "table.ant-data-table", "Address"),
				Arguments.of(browser, "bean-dynamic-data-table", "table.ant-data-table", "Address"),
				Arguments.of(browser, "tree-grid", "table.antilia-resizable-columns", "Name"),
				Arguments.of(browser, "master-detail",
					".master-detail__table:nth-of-type(1) table", "Country"),
				Arguments.of(browser, "master-detail",
					".master-detail__table:nth-of-type(2) table", "Born")));
	}

	@ParameterizedTest(name = "{0} {1} {2}")
	@MethodSource("tables")
	void aColumnDraggedByItsEdgeStaysWiderAfterTheAnswerAndAReload(SeleniumBrowser browser,
		String page, String table, String header)
	{
		driver = browser.newDriver(1400, 1100);
		wait = new WebDriverWait(driver, Duration.ofSeconds(10), Duration.ofMillis(20));
		wait.ignoring(StaleElementReferenceException.class);
		driver.get("http://localhost:" + localPort + "/" + page);
		awaitReady(table, header);

		double before = width(table, header);
		js().executeScript(COUNT_ANSWERS);
		WebElement edge = headerCell(table, header)
			.findElement(By.className("antilia-col-resizer"));
		new Actions(driver).clickAndHold(edge)
			.moveByOffset(DRAG / 2, 0)
			.moveByOffset(DRAG / 2, 0)
			.release()
			.perform();
		wait.until(d -> width(table, header) >= before + DRAG - 10);
		wait.until(d -> ((Number)js().executeScript("return window.answers;")).intValue() > 0);
		awaitNoVeil();
		double resized = width(table, header);
		assertTrue(resized >= before + DRAG - 10,
			"the width after the answer: " + resized + " from " + before);

		driver.navigate().refresh();
		awaitReady(table, header);

		assertAbout(resized, width(table, header), "the width after a reload");
	}

	static Stream<Arguments> movablePages()
	{
		return Stream.of(SeleniumBrowser.values())
			.flatMap(browser -> Stream.of(Arguments.of(browser, "dynamic-data-table"),
				Arguments.of(browser, "bean-dynamic-data-table")));
	}

	/**
	 * A column dragged by its title, a link that sorts, moves, followed by a copy of its header cell,
	 * and the table is not sorted (#348).
	 */
	@ParameterizedTest(name = "{0} {1}")
	@MethodSource("movablePages")
	void aColumnDraggedByItsTitleMovesAndIsNotSorted(SeleniumBrowser browser, String page)
	{
		String table = "table.ant-data-table";
		driver = browser.newDriver(1400, 1100);
		wait = new WebDriverWait(driver, Duration.ofSeconds(10), Duration.ofMillis(20));
		wait.ignoring(StaleElementReferenceException.class);
		driver.get("http://localhost:" + localPort + "/" + page);
		awaitReady(table, "First Name");
		assertEquals(List.of("First Name", "Last Name"), movableTitles().subList(0, 2));

		WebElement header = headerCell(table, "First Name");
		WebElement next = headerCell(table, "Last Name");
		String color = header.getCssValue("color");
		new Actions(driver)
			.clickAndHold(header.findElement(By.className("ant-data-table-sort-title")))
			.moveByOffset(20, 0)
			.moveToElement(next, next.getRect().getWidth() / 4, 0)
			.perform();

		WebElement copy = driver.findElement(By.cssSelector(".antilia-col-move-ghost > th"));
		assertEquals("First Name", copy.getText().replaceAll("[▲▼]", "").trim());
		assertEquals(color, copy.getCssValue("color"));
		assertAbout(header.getRect().getWidth(), copy.getRect().getWidth(), "the copy's width");

		new Actions(driver).release().perform();
		// the header cells are gone while the table is rendered again
		wait.until(d -> movableTitles().contains("First Name") &&
			movableTitles().indexOf("First Name") > movableTitles().indexOf("Last Name"));
		awaitNoVeil();
		assertTrue(driver.findElements(By.className("antilia-col-move-ghost")).isEmpty());
		assertTrue(driver.findElements(By.cssSelector(
			"th[aria-sort='ascending'], th[aria-sort='descending']")).isEmpty(),
			"the table was sorted");
	}

	private List<String> movableTitles()
	{
		return driver.findElements(By.cssSelector("table.ant-data-table th[data-movable]")).stream()
			.map(cell -> cell.getText().replaceAll("[▲▼]", "").trim())
			.toList();
	}

	private void awaitReady(String table, String header)
	{
		wait.until(d -> Boolean.TRUE.equals(js().executeScript(
			"return document.readyState === 'complete' && !!(window.Wicket && Wicket.Event);")));
		wait.until(d -> headerCell(table, header) != null);
		awaitNoVeil();
	}

	private void awaitNoVeil()
	{
		wait.until(d -> driver.findElements(By.cssSelector(".wicket-veil")).isEmpty());
	}

	/**
	 * @return the header cell shown with the given text and an edge to drag, in the first table
	 *         shown; {@code null} if there is none
	 */
	private WebElement headerCell(String table, String header)
	{
		return driver.findElements(By.cssSelector(table + " th:has(.antilia-col-resizer)")).stream()
			.filter(WebElement::isDisplayed)
			.filter(cell -> cell.getText().replaceAll("[▲▼]", "").trim().equals(header))
			.findFirst()
			.orElse(null);
	}

	private double width(String table, String header)
	{
		return headerCell(table, header).getRect().getWidth();
	}

	private static void assertAbout(double expected, double actual, String message)
	{
		assertTrue(Math.abs(expected - actual) <= 2, message + ": expected about " + expected +
			" but was " + actual);
	}

	private JavascriptExecutor js()
	{
		return (JavascriptExecutor)driver;
	}
}
